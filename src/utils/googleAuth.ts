const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

export const isGoogleSignInConfigured = (): boolean => Boolean(GOOGLE_CLIENT_ID);

declare global {
    interface Window {
        google?: {
            accounts: {
                id: {
                    initialize: (config: {
                        client_id: string;
                        callback: (response: { credential?: string }) => void;
                    }) => void;
                    renderButton: (
                        parent: HTMLElement,
                        options: {
                            type: 'standard';
                            theme: 'filled_black';
                            size: 'large';
                            text: 'continue_with';
                            shape: 'rectangular';
                            logo_alignment: 'left';
                            width: number;
                        }
                    ) => void;
                };
            };
        };
    }
}

let scriptLoadPromise: Promise<void> | null = null;

const loadGoogleScript = (): Promise<void> => {
    if (window.google?.accounts?.id) return Promise.resolve();
    if (scriptLoadPromise) return scriptLoadPromise;

    const pending = new Promise<void>((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        script.defer = true;
        script.onload = () => resolve();
        script.onerror = () => {
            script.remove();
            reject(new Error('Could not reach Google. Check your connection and try again.'));
        };
        document.head.appendChild(script);
    });

    scriptLoadPromise = pending.catch((error: unknown) => {
        scriptLoadPromise = null;
        throw error;
    });
    return scriptLoadPromise;
};

export const mountGoogleSignInButton = async (
    container: HTMLElement,
    onCredential: (credential: string) => void,
    onError: (error: Error) => void,
    signal: AbortSignal
): Promise<void> => {
    if (!GOOGLE_CLIENT_ID) {
        throw new Error('Google sign-in is not configured for this deployment yet.');
    }

    await loadGoogleScript();
    if (signal.aborted) return;

    const googleIdentity = window.google?.accounts.id;
    if (!googleIdentity) {
        throw new Error('Google sign-in could not be initialized. Please refresh and try again.');
    }

    googleIdentity.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (response) => {
            if (signal.aborted) return;
            if (response.credential) {
                onCredential(response.credential);
            } else {
                onError(new Error('Google did not return a sign-in response. Please try again.'));
            }
        },
    });

    const availableWidth = Math.floor(
        container.parentElement?.getBoundingClientRect().width
        || container.getBoundingClientRect().width
    );
    googleIdentity.renderButton(container, {
        type: 'standard',
        theme: 'filled_black',
        size: 'large',
        text: 'continue_with',
        shape: 'rectangular',
        logo_alignment: 'left',
        width: Math.min(400, Math.max(120, availableWidth)),
    });
};
