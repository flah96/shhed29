import { Component, type ErrorInfo, type ReactNode } from 'react';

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
    return {
      hasError: true,
      message: error.message || 'حدث خطأ غير متوقع أثناء عرض الصفحة.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Sudnoya UI Error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="sudnoya-container py-16">
          <div className="card-flat p-8 text-center max-w-xl mx-auto">
            <h1 className="text-2xl font-bold text-[#0B3B60] mb-3">
              تعذر تحميل هذا الجزء من الصفحة
            </h1>
            <p className="text-[#5B6B7F] mb-6 leading-relaxed">
              حدّث الصفحة أو عد إلى الرئيسية. إذا استمرت المشكلة تأكد من اتصال الإنترنت.
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.href = '/';
              }}
              className="btn-primary px-6 py-2.5 font-bold text-sm cursor-pointer"
            >
              العودة إلى الرئيسية
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
