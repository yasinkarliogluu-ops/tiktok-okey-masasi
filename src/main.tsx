import { Component, ErrorInfo, ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface BoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  state: BoundaryState = { hasError: false };

  static getDerivedStateFromError(): BoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Oyun yüklenirken hata oluştu:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh w-full flex flex-col items-center justify-center bg-[#120420] text-white p-6 text-center">
          <p className="font-display text-[20px] font-extrabold text-amber-300">
            TikTok Okey Masası
          </p>
          <p className="mt-2 text-[13px] text-amber-100/85">
            Oyun yeniden yükleniyor...
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false })}
            className="mt-4 rounded-xl bg-amber-400 text-[#221102] px-5 py-2.5 font-display text-[14px] font-extrabold cursor-pointer"
          >
            Tekrar Aç
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
