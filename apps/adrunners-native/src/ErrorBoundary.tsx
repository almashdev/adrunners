import { Component, type ReactNode } from 'react';
import { Button, Empty, Screen } from './ui';

/** A part of the app that breaks says so and offers a way on, instead of closing the whole app. `onReset` runs before it draws again. */
export class ErrorBoundary extends Component<{ children: ReactNode; onReset?: () => void; onError?: (e: Error) => void }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  componentDidCatch(e: Error) { this.props.onError?.(e); }
  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <Screen>
        <Empty icon="triangle-alert" title="This screen stopped working" body="Your data is safe. Open it again, and if it keeps happening write to us from the Contact page." />
        <Button title="Open it again" icon="refresh-cw" onPress={() => { this.props.onReset?.(); this.setState({ broken: false }); }} />
      </Screen>
    );
  }
}
