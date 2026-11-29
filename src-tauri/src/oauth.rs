use std::io::{ErrorKind, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use tauri::{AppHandle, Manager, State};
use tauri_plugin_opener::OpenerExt;

const LOGIN_TIMEOUT: Duration = Duration::from_secs(300);
const POLL_INTERVAL: Duration = Duration::from_millis(50);
const BIND_MAX_ATTEMPTS: usize = 16;

#[derive(Default)]
pub struct OAuthLoopbackState {
  active_cancel: Mutex<Option<Arc<AtomicBool>>>,
}

impl OAuthLoopbackState {
  fn replace_active(&self, next: Arc<AtomicBool>) {
    let mut guard = self
      .active_cancel
      .lock()
      .unwrap_or_else(|poisoned| poisoned.into_inner());
    if let Some(previous) = guard.replace(next) {
      previous.store(true, Ordering::SeqCst);
    }
  }

  fn clear_if_same(&self, current: &Arc<AtomicBool>) {
    let mut guard = self
      .active_cancel
      .lock()
      .unwrap_or_else(|poisoned| poisoned.into_inner());
    let is_same = guard
      .as_ref()
      .is_some_and(|active| Arc::ptr_eq(active, current));
    if is_same {
      *guard = None;
    }
  }

  fn cancel_active(&self) {
    let mut guard = self
      .active_cancel
      .lock()
      .unwrap_or_else(|poisoned| poisoned.into_inner());
    if let Some(active) = guard.take() {
      active.store(true, Ordering::SeqCst);
    }
  }
}

#[tauri::command]
pub fn cancel_oauth_loopback_login(state: State<'_, OAuthLoopbackState>) {
  state.cancel_active();
}

#[tauri::command]
pub async fn start_oauth_loopback_login(
  app: AppHandle,
  state: State<'_, OAuthLoopbackState>,
  auth_url: String,
  port: u16,
  callback_path: String,
) -> Result<String, String> {
  if !auth_url.starts_with("https://") && !auth_url.starts_with("http://") {
    return Err("La URL de autenticación debe usar http:// o https://.".to_string());
  }
  if port == 0 {
    return Err("El puerto de callback OAuth debe ser un puerto fijo válido.".to_string());
  }

  let normalized_path = normalize_callback_path(&callback_path);
  let cancel_flag = Arc::new(AtomicBool::new(false));
  state.replace_active(Arc::clone(&cancel_flag));

  let bind_cancel = Arc::clone(&cancel_flag);
  let bind_result = tauri::async_runtime::spawn_blocking(move || {
    bind_loopback_listener(port, &bind_cancel)
  })
  .await
  .map_err(|err| format!("Error interno preparando el servidor OAuth local: {err}"))?;

  let listener = match bind_result {
    Ok(listener) => listener,
    Err(err) => {
      state.clear_if_same(&cancel_flag);
      return Err(err);
    }
  };

  if let Err(err) = listener.set_nonblocking(true) {
    state.clear_if_same(&cancel_flag);
    return Err(format!("No se pudo configurar el listener OAuth local: {err}"));
  }

  if let Err(err) = app.opener().open_url(auth_url.as_str(), None::<&str>) {
    cancel_flag.store(true, Ordering::SeqCst);
    state.clear_if_same(&cancel_flag);
    return Err(format!(
      "No se pudo abrir el navegador del sistema para iniciar sesión: {err}"
    ));
  }

  let wait_cancel = Arc::clone(&cancel_flag);
  let wait_result = tauri::async_runtime::spawn_blocking(move || {
    wait_for_callback(listener, port, &normalized_path, &wait_cancel)
  })
  .await
  .map_err(|err| format!("Error interno esperando el callback OAuth local: {err}"));

  state.clear_if_same(&cancel_flag);

  let callback_url = match wait_result {
    Ok(Ok(url)) => url,
    Ok(Err(err)) => return Err(err),
    Err(err) => return Err(err),
  };

  if let Some(window) = app.get_webview_window("main") {
    let _ = window.unminimize();
    let _ = window.show();
    let _ = window.set_focus();
  }

  Ok(callback_url)
}

fn normalize_callback_path(raw: &str) -> String {
  let trimmed = raw.trim();
  if trimmed.is_empty() {
    return "/auth/callback".to_string();
  }
  if trimmed.starts_with('/') {
    trimmed.to_string()
  } else {
    format!("/{trimmed}")
  }
}

fn paths_match(request_path: &str, expected_path: &str) -> bool {
  let a = request_path.trim_end_matches('/');
  let b = expected_path.trim_end_matches('/');
  a == b
}

fn bind_loopback_listener(port: u16, cancel_flag: &AtomicBool) -> Result<TcpListener, String> {
  for attempt in 0..BIND_MAX_ATTEMPTS {
    if cancel_flag.load(Ordering::SeqCst) {
      return Err("Inicio de sesión cancelado.".to_string());
    }
    match TcpListener::bind(("127.0.0.1", port)) {
      Ok(listener) => return Ok(listener),
      Err(err) if err.kind() == ErrorKind::AddrInUse && attempt + 1 < BIND_MAX_ATTEMPTS => {
        std::thread::sleep(POLL_INTERVAL);
      }
      Err(err) if err.kind() == ErrorKind::AddrInUse => {
        return Err(format!(
          "El puerto local 127.0.0.1:{port} está ocupado por otro proceso. Ciérralo e intenta iniciar sesión nuevamente."
        ));
      }
      Err(err) => {
        return Err(format!(
          "No se pudo abrir el servidor local de callback en 127.0.0.1:{port}: {err}"
        ));
      }
    }
  }

  Err(format!(
    "No se pudo reservar el puerto local 127.0.0.1:{port}."
  ))
}

fn wait_for_callback(
  listener: TcpListener,
  port: u16,
  expected_path: &str,
  cancel_flag: &AtomicBool,
) -> Result<String, String> {
  let deadline = Instant::now() + LOGIN_TIMEOUT;

  loop {
    if cancel_flag.load(Ordering::SeqCst) {
      return Err("Inicio de sesión cancelado.".to_string());
    }
    if Instant::now() >= deadline {
      return Err(
        "Tiempo de espera agotado esperando la confirmación de SpacetimeAuth en el navegador."
          .to_string(),
      );
    }

    match listener.accept() {
      Ok((mut stream, _addr)) => {
        if let Some(callback_url) = handle_connection(&mut stream, port, expected_path) {
          return Ok(callback_url);
        }
      }
      Err(err) if err.kind() == ErrorKind::WouldBlock => {
        std::thread::sleep(POLL_INTERVAL);
      }
      Err(err) => {
        return Err(format!("Error recibiendo el callback OAuth local: {err}"));
      }
    }
  }
}

fn handle_connection(
  stream: &mut TcpStream,
  port: u16,
  expected_path: &str,
) -> Option<String> {
  let _ = stream.set_read_timeout(Some(Duration::from_secs(2)));
  let _ = stream.set_write_timeout(Some(Duration::from_secs(2)));

  let mut buffer = [0u8; 8192];
  let bytes_read = match stream.read(&mut buffer) {
    Ok(n) if n > 0 => n,
    _ => return None,
  };

  let request = String::from_utf8_lossy(&buffer[..bytes_read]);
  let first_line = request.lines().next()?;
  let mut parts = first_line.split_whitespace();
  let method = parts.next()?;
  let target = parts.next()?;

  if method != "GET" {
    let _ = stream.write_all(
      b"HTTP/1.1 405 Method Not Allowed\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
    );
    let _ = stream.flush();
    return None;
  }

  let (path, query) = match target.split_once('?') {
    Some((p, q)) => (p, Some(q)),
    None => (target, None),
  };

  if !paths_match(path, expected_path) {
    let _ = stream.write_all(
      b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
    );
    let _ = stream.flush();
    return None;
  }

  let has_error = query
    .map(|q| q.split('&').any(|pair| pair.starts_with("error=")))
    .unwrap_or(false);

  let html = build_callback_html(has_error);
  let response = format!(
    "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n{}",
    html.len(),
    html
  );
  let _ = stream.write_all(response.as_bytes());
  let _ = stream.flush();

  Some(format!("http://127.0.0.1:{port}{target}"))
}

fn build_callback_html(has_error: bool) -> &'static str {
  if has_error {
    r#"<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Venezuela Juega Backoffice — Error de autenticación</title>
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #0b1120; color: #e2e8f0; font-family: system-ui, -apple-system, sans-serif; padding: 24px; }
    .card { max-width: 440px; width: 100%; background: #111827; border: 1px solid #334155; border-radius: 20px; padding: 32px; text-align: center; box-shadow: 0 20px 50px rgba(0,0,0,.45); }
    h1 { margin: 0 0 10px; font-size: 20px; color: #f87171; }
    p { margin: 0; font-size: 14px; line-height: 1.6; color: #94a3b8; }
  </style>
</head>
<body>
  <div class="card">
    <h1>No se pudo completar el inicio de sesión</h1>
    <p>Puedes cerrar esta pestaña y volver a la aplicación de escritorio de Venezuela Juega Backoffice para ver el detalle.</p>
  </div>
</body>
</html>"#
  } else {
    r#"<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Venezuela Juega Backoffice — Sesión iniciada</title>
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #0b1120; color: #e2e8f0; font-family: system-ui, -apple-system, sans-serif; padding: 24px; }
    .card { max-width: 440px; width: 100%; background: #111827; border: 1px solid #1e293b; border-radius: 20px; padding: 32px; text-align: center; box-shadow: 0 20px 50px rgba(0,0,0,.45); }
    h1 { margin: 0 0 10px; font-size: 20px; color: #2dd4bf; }
    p { margin: 0; font-size: 14px; line-height: 1.6; color: #94a3b8; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Sesión confirmada</h1>
    <p>Ya puedes cerrar esta pestaña y continuar en la aplicación de escritorio de Venezuela Juega Backoffice.</p>
  </div>
  <script>setTimeout(function () { try { window.close(); } catch (_) {} }, 1200);</script>
</body>
</html>"#
  }
}
