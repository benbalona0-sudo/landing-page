import {Component, useEffect, type ErrorInfo, type ReactNode} from 'react';
import {replaceRoute, useHashRoute} from './app/router';
import {useAuth} from './data/authStore';
import {useProfile} from './data/profileStore';
import {AuthScreen} from './screens/AuthScreen';
import {DevComponentsScreen} from './screens/DevComponentsScreen';
import {DevTestsScreen} from './screens/DevTestsScreen';
import {DeviceLimitScreen} from './screens/DeviceLimitScreen';
import {LandingScreen} from './screens/LandingScreen';
import {LessonScreen} from './screens/LessonScreen';
import {OnboardingScreen, resolveOnboardingStep} from './screens/OnboardingScreen';
import {ParcoursScreen} from './screens/ParcoursScreen';
import {ProfilScreen} from './screens/ProfilScreen';
import {ProgressionScreen} from './screens/ProgressionScreen';
import {Card, PrimaryButton, SecondaryButton, SpinnerIcon} from './ui';

interface ErrorBoundaryState {
  errorMessage: string | null;
}

class AppErrorBoundary extends Component<{children: ReactNode}, ErrorBoundaryState> {
  state: ErrorBoundaryState = {errorMessage: null};

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      errorMessage: error?.message || "Une erreur inattendue s'est produite.",
    };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Handled visibly via fallback UI
  }

  render() {
    if (this.state.errorMessage) {
      return (
        <main className="min-h-screen bg-surface text-on-surface max-w-md mx-auto px-page-margin py-gutter-xl flex flex-col justify-center gap-gutter-lg">
          <Card variant="error" className="flex flex-col gap-gutter-md">
            <h1 className="text-2xl font-bold text-error">Erreur d&apos;affichage</h1>
            <p className="text-base text-on-error-surface break-words">
              {this.state.errorMessage}
            </p>
            <PrimaryButton onClick={() => window.location.reload()}>
              Recharger l&apos;application
            </PrimaryButton>
            <SecondaryButton
              onClick={() => {
                try {
                  window.localStorage.clear();
                } catch {
                  // Ignore storage access errors
                }
                window.location.hash = '#/onboarding/bienvenue';
                window.location.reload();
              }}
            >
              Réinitialiser les données locales
            </SecondaryButton>
          </Card>
        </main>
      );
    }

    return this.props.children;
  }
}

function isOnboardingRoute(route: string): boolean {
  return route === '/onboarding' || route.startsWith('/onboarding/');
}

function AppRoutes() {
  const route = useHashRoute();
  const profile = useProfile();
  const auth = useAuth();
  const isDevRoute = route === '/dev-tests' || route === '/dev-components' || route === '/landing';
  const isSignedInOrPreview = Boolean(auth.user) || auth.previewBypass;

  useEffect(() => {
    if (isDevRoute || !auth.initialized) {
      return;
    }

    if (!isSignedInOrPreview || auth.deviceLimitBlocked) {
      return;
    }

    if (!profile.onboarded && !isOnboardingRoute(route)) {
      replaceRoute('/onboarding/bienvenue');
    } else if (profile.onboarded && (isOnboardingRoute(route) || route === '/connexion')) {
      replaceRoute('/');
    }
  }, [auth.deviceLimitBlocked, auth.initialized, isDevRoute, isSignedInOrPreview, profile.onboarded, route]);

  if (route === '/dev-tests') {
    return <DevTestsScreen />;
  }

  if (route === '/dev-components') {
    return <DevComponentsScreen />;
  }

  if (route === '/landing') {
    return <LandingScreen />;
  }

  if (!auth.initialized) {
    return (
      <main className="min-h-screen bg-surface text-on-surface max-w-md mx-auto px-page-margin flex flex-col items-center justify-center gap-gutter-md">
        <SpinnerIcon className="w-8 h-8 animate-spin text-accent-lime" />
        <p className="text-base text-dim-text">Chargement de ton compte…</p>
      </main>
    );
  }

  if (auth.deviceLimitBlocked) {
    return <DeviceLimitScreen />;
  }

  if (!isSignedInOrPreview) {
    if (route === '/connexion') {
      return <AuthScreen />;
    }
    return <LandingScreen />;
  }

  if (!profile.onboarded) {
    return <OnboardingScreen step={resolveOnboardingStep(route)} />;
  }

  if (route === '/progression') {
    return <ProgressionScreen />;
  }

  if (route === '/profil') {
    return <ProfilScreen />;
  }

  if (route === '/mistakes') {
    return <LessonScreen moduleId="mistakes" />;
  }

  if (route.startsWith('/lesson/')) {
    const moduleId = route.slice('/lesson/'.length);
    return <LessonScreen moduleId={moduleId} />;
  }

  return <ParcoursScreen />;
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AppRoutes />
    </AppErrorBoundary>
  );
}
