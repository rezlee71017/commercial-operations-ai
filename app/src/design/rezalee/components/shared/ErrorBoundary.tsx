"use client";

import { Component, type ReactNode } from "react";

export default class ErrorBoundary extends Component<{ children: ReactNode; label?: string }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }


  render() {
    if (this.state.failed) {
      return <section role="alert" className="rounded-2xl border border-red-300 bg-red-50 p-6 text-sm text-red-900">
        <h2 className="font-semibold">{this.props.label ?? "This workspace section"} could not be displayed.</h2>
        <p className="mt-2">Reload this section or return to the previous workspace view. No business action was executed by this error boundary.</p>
      </section>;
    }
    return this.props.children;
  }
}
