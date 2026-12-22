import {useState} from 'react';
import {
  disconnectDeviceAndRetry,
  logout,
  retryDeviceRegistration,
  useAuth,
} from '../data/authStore';
import {
  AlertTriangleIcon,
  Card,
  CloseIcon,
  PrimaryButton,
  SecondaryButton,
  TextButton,
  playTapSound,
} from '../ui';

function formatLastSeen(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Récemment';
  }
}

export function DeviceLimitScreen() {
  const auth = useAuth();
  const [busyDeviceId, setBusyDeviceId] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleRemove = async (deviceId: string) => {
    playTapSound();
    setErrorMessage(null);
    setBusyDeviceId(deviceId);
    try {
      const res = await disconnectDeviceAndRetry(deviceId);
      if (!res.ok) {
        setErrorMessage(res.error ?? 'Impossible de déconnecter cet appareil.');
      }
    } finally {
      setBusyDeviceId(null);
    }
  };

  const handleRetry = async () => {
    playTapSound();
    setErrorMessage(null);
    setRetrying(true);
    try {
      const res = await retryDeviceRegistration();
      if (!res.ok) {
        setErrorMessage(res.error ?? 'Limite d’appareils toujours atteinte.');
      }
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between gap-gutter-xl bg-surface text-on-surface max-w-md mx-auto px-page-margin py-gutter-xl">
      <main className="flex-1 flex flex-col justify-center gap-gutter-lg">
        <div className="flex flex-col gap-gutter-sm">
          <span
            className="w-14 h-14 rounded-xl bg-card border border-warning flex items-center justify-center text-warning"
            aria-hidden="true"
          >
            <AlertTriangleIcon className="w-7 h-7" />
          </span>
          <h1 className="text-[28px] leading-[34px] font-bold text-on-surface text-balance">
            Limite de {auth.maxDevices} appareils atteinte
          </h1>
          <p className="text-base leading-6 text-dim-text text-pretty">
            Ton compte Lumo est déjà utilisé sur {auth.devices.length} appareils.
            Déconnecte un ancien appareil pour autoriser celui-ci.
          </p>
        </div>

        {errorMessage && (
          <Card variant="error" role="alert">
            <p className="text-base text-on-error-surface">{errorMessage}</p>
          </Card>
        )}

        <div className="flex flex-col gap-gutter-md">
          {auth.devices.map((device) => (
            <Card
              key={device.device_id}
              variant="base"
              className="flex items-center justify-between gap-gutter-md"
            >
              <div className="flex flex-col gap-gutter-xs min-w-0">
                <span className="text-base font-bold text-on-card truncate">
                  {device.label || 'Appareil enregistré'}
                </span>
                <span className="text-base text-dim-text">
                  Vu : {formatLastSeen(device.derniere_connexion)}
                </span>
              </div>
              <SecondaryButton
                fullWidth={false}
                loading={busyDeviceId === device.device_id}
                loadingLabel="…"
                onClick={() => handleRemove(device.device_id)}
                icon={<CloseIcon className="w-4 h-4 shrink-0" />}
                className="shrink-0"
              >
                Retirer
              </SecondaryButton>
            </Card>
          ))}
        </div>
      </main>

      <footer className="flex flex-col items-center gap-gutter-sm">
        <PrimaryButton
          onClick={handleRetry}
          loading={retrying}
          loadingLabel="Vérification…"
        >
          Réessayer sur cet appareil
        </PrimaryButton>
        <TextButton onClick={() => void logout()}>
          Se déconnecter
        </TextButton>
      </footer>
    </div>
  );
}
