import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  title: string;
  description: string;
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('View error boundary caught an error:', error, info);
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false });
  };

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <section className="bg-white rounded-2xl border border-[#FECDCA] p-6 md:p-8 text-center space-y-4">
          <h2 className="text-[19px] font-bold text-[#1A221E]">{this.props.title}</h2>
          <p className="text-[14px] text-[#4A5751] max-w-md mx-auto leading-relaxed">
            {this.props.description}
          </p>
          <p className="text-[13px] text-[#5C6963]">
            保存済みの馬プロフィール・レースデータおよび一時保存された入力内容は削除されていません。
          </p>
          <div className="pt-1 flex justify-center">
            <button
              type="button"
              onClick={this.handleRetry}
              className="min-h-[48px] px-6 rounded-xl bg-[#1B5E3C] text-white text-[15px] font-bold hover:bg-[#14482E] transition-colors cursor-pointer"
            >
              画面を再表示する
            </button>
          </div>
        </section>
      );
    }

    return this.props.children;
  }
}
