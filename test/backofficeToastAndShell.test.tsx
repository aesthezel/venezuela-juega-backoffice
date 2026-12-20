// @vitest-environment happy-dom
import { describe, it, expect, afterEach } from 'vitest';
import { render, fireEvent, cleanup, waitFor } from '@testing-library/preact';
import {
    ToastProvider,
    useFeedbackToast,
    formatFormErrorMessage,
} from '@/common/components/ui/Toast';

const FeedbackHarness = () => {
    const { feedback, error, setFeedback, setError } = useFeedbackToast({
        successTitle: 'Guardado',
        errorTitle: 'Fallo',
    });

    return (
        <div>
            <button type="button" onClick={() => setFeedback('Configuración actualizada.')}>
                Emit Success
            </button>
            <button
                type="button"
                onClick={() => setError('SenderError: Permiso denegado en SpacetimeDB.')}
            >
                Emit Error
            </button>
            {feedback && <p data-testid="inline-feedback">{feedback}</p>}
            {error && <p data-testid="inline-error">{error}</p>}
        </div>
    );
};

describe('Backoffice ToastProvider and useFeedbackToast', () => {
    afterEach(() => {
        cleanup();
    });

    it('fires a success toast and keeps inline feedback in sync', async () => {
        const { getByText, getByTestId, queryByTestId, getByLabelText } = render(
            <ToastProvider>
                <FeedbackHarness />
            </ToastProvider>
        );

        fireEvent.click(getByText('Emit Success'));

        expect(getByTestId('inline-feedback').textContent).toBe('Configuración actualizada.');
        const toastEl = getByTestId('bo-toast-success');
        expect(toastEl.textContent).toContain('Guardado');
        expect(toastEl.textContent).toContain('Configuración actualizada.');

        fireEvent.click(getByLabelText('Cerrar notificación'));
        await waitFor(() => {
            expect(queryByTestId('bo-toast-success')).toBeNull();
        });
    });

    it('strips SenderError prefix for both inline error and error toast', () => {
        const { getByText, getByTestId } = render(
            <ToastProvider>
                <FeedbackHarness />
            </ToastProvider>
        );

        fireEvent.click(getByText('Emit Error'));

        expect(getByTestId('inline-error').textContent).toBe('Permiso denegado en SpacetimeDB.');
        const toastEl = getByTestId('bo-toast-error');
        expect(toastEl.textContent).toContain('Fallo');
        expect(toastEl.textContent).toContain('Permiso denegado en SpacetimeDB.');
    });

    it('formats errors safely with fallback', () => {
        expect(formatFormErrorMessage(new Error('SenderError: Error de red'))).toBe('Error de red');
        expect(formatFormErrorMessage('', 'Fallback')).toBe('Fallback');
    });
});
