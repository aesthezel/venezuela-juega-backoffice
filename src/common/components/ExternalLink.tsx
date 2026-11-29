import { ComponentChildren, JSX } from 'preact';
import { isTauriRuntime, openExternalUrl } from '@/platform/desktop';

export interface ExternalLinkProps
    extends Omit<JSX.HTMLAttributes<HTMLAnchorElement>, 'href' | 'target' | 'rel'> {
    href: string;
    children: ComponentChildren;
}

export const ExternalLink = ({ href, onClick, children, ...rest }: ExternalLinkProps) => {
    const handleClick: JSX.MouseEventHandler<HTMLAnchorElement> = (event) => {
        if (onClick) {
            onClick.call(event.currentTarget, event);
        }
        if (event.defaultPrevented) return;

        if (isTauriRuntime()) {
            event.preventDefault();
            void openExternalUrl(href).catch((err) => {
                console.error('No se pudo abrir el enlace externo:', err);
            });
        }
    };

    return (
        <a
            {...rest}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleClick}
        >
            {children}
        </a>
    );
};
