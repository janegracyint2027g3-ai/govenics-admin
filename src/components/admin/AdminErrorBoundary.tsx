// src/components/admin/AdminErrorBoundary.tsx
// Global React Error Boundary for GOVENICS Super Admin Portal — prevents blank white screens
// and provides one-click recovery on transient render or stale-deployment chunk errors.

import React from "react";
import { AlertTriangle, RefreshCw, Home } from "lucide-react";

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class AdminErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message || "An unexpected rendering error occurred.",
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("[GOVENICS Admin ErrorBoundary]", error, info?.componentStack);
    const msg = String(error?.message || "");
    if (/Failed to fetch dynamically imported module|Importing a module script failed|ChunkLoadError/i.test(msg)) {
      try {
        const key = "gov_admin_eb_reloaded";
        if (!sessionStorage.getItem(key)) {
          sessionStorage.setItem(key, "1");
          window.location.reload();
        }
      } catch {
        // fallback to recovery UI
      }
    }
  }

  handleHardReload = () => {
    window.location.reload();
  };

  handleGoHome = () => {
    window.location.href = "/";
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F3F6FB] flex items-center justify-center p-6 text-left">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl shadow-lg overflow-hidden">
            <div className="bg-gradient-to-r from-[#0C1B3A] via-[#0C2D9C] to-[#2457D6] text-white px-6 py-4 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-white" />
              </div>
              <div>
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-blue-200">
                  GOVENICS Super Admin
                </div>
                <h1 className="text-base font-black">View Recovery Required</h1>
              </div>
            </div>

            <div className="p-6 space-y-4 text-xs text-slate-600">
              <p className="leading-relaxed">
                This page encountered an unexpected state (often caused by a recent portal deployment in an already-open tab). Reloading restores the latest version immediately.
              </p>
              {this.state.errorMessage && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 font-mono text-[11px] text-slate-700 break-words">
                  {this.state.errorMessage}
                </div>
              )}
              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={this.handleHardReload}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0C2D9C] hover:bg-[#2457D6] text-white font-extrabold transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Reload Page</span>
                </button>
                <button
                  type="button"
                  onClick={this.handleGoHome}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-[#0C1B3A] font-bold transition-colors"
                >
                  <Home className="w-3.5 h-3.5" />
                  <span>Overview</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
