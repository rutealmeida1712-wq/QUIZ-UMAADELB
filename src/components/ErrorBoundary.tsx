import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    let display = error.message || 'Ocorreu um erro inesperado na interface.';
    try {
      const parsed = JSON.parse(display);
      if (parsed?.error) display = `Erro de dados: ${parsed.error}`;
    } catch {
      // plain error string
    }
    return { hasError: true, message: display };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary capturou erro:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F4F5F7] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E2E6ED] rounded-xl p-8 text-center">
            <div className="w-12 h-12 mx-auto rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-[#B87314] mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="font-display text-xl font-bold text-[#0E1726] mb-2">
              Algo interrompeu a página
            </h1>
            <p className="text-sm text-[#5A6577] mb-6 leading-relaxed">
              {this.state.message}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0E1726] text-white text-sm font-medium hover:bg-[#1D3557] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Recarregar aplicativo
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
