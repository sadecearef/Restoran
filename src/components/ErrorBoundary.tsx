import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Gözlənilməz xəta baş verdi.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-dvh items-center justify-center bg-[#080706] px-6 text-center text-[#F7F2E8]">
          <div className="max-w-sm rounded-2xl border border-[#D4AF66]/35 bg-[#15120F] p-6">
            <h1 className="font-display text-2xl font-bold text-[#D4AF66]">
              Xəta baş verdi
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-[#9F978A] break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 rounded-full bg-[#D4AF66] px-5 py-2 text-xs font-semibold text-[#11100E]"
            >
              Səhifəni yenilə
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
