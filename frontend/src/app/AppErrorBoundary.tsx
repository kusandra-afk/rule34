import { Component, type ErrorInfo, type ReactNode } from 'react';
import { t } from '../shared/i18n/i18n';

interface AppErrorBoundaryProps {
    children: ReactNode;
}

interface AppErrorBoundaryState {
    hasError: boolean;
}

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
    state: AppErrorBoundaryState = { hasError: false };

    static getDerivedStateFromError(): AppErrorBoundaryState {
        return { hasError: true };
    }

    componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
        console.error('[R34] app crashed', error, errorInfo);
    }

    render() {
        if (this.state.hasError) {
            return (
                <div className="app-crash" role="alert">
                    <h1>{t('Что-то пошло не так')}</h1>
                    <p>{t('Перезагрузите страницу, чтобы продолжить.')}</p>
                    <button type="button" onClick={() => location.reload()}>
                        {t('Перезагрузить страницу')}
                    </button>
                </div>
            );
        }
        return this.props.children;
    }
}
