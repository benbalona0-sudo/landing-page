import {useState, type FormEvent, type ReactNode} from 'react';
import {navigate} from '../app/router';
import {
  INSTALL_STEPS,
  LANDING_COUNTRIES,
  LANDING_FAQ_ITEMS,
  LANDING_FIELDS,
  LANDING_STEPS,
  RECENT_WORDS_PREVIEW,
} from './landingData';

const INTEREST_STORAGE_KEY = 'lumo.landing_interest.v1';

interface SavedInterest {
  country: string;
  field: string;
}

function readSavedInterest(): SavedInterest | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(INTEREST_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedInterest>;
    if (typeof parsed.country === 'string' && typeof parsed.field === 'string') {
      return {country: parsed.country, field: parsed.field};
    }
    return null;
  } catch {
    return null;
  }
}

function writeSavedInterest(value: SavedInterest | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!value) {
      window.localStorage.removeItem(INTEREST_STORAGE_KEY);
    } else {
      window.localStorage.setItem(INTEREST_STORAGE_KEY, JSON.stringify(value));
    }
  } catch {
    // Ignore storage access errors cleanly
  }
}

/**
 * Logo Lumo : ampoule avec coche à l'intérieur d'un carré indigo arrondi.
 */
function LumoLogoMark({size = 36}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="40" height="40" rx="10" fill="#312E81" />
      <path
        d="M15.5 29h9M17 32.5h6"
        stroke="#A3E635"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M25.2 25.5c.4-1.4 1.1-2.5 2.1-3.5A9.5 9.5 0 0 0 30 15.5C30 10 25.5 5.5 20 5.5S10 10 10 15.5c0 2.5.9 4.8 2.7 6.5 1 1 1.7 2.1 2.1 3.5"
        stroke="#F1F5F9"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M16 15.8l2.7 2.7 5.6-5.8"
        stroke="#A3E635"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function StepIcon({kind}: {kind: 'book' | 'clock' | 'repeat'}) {
  if (kind === 'book') {
    return (
      <svg viewBox="0 0 24 24" className="w-6 h-6 text-[#A3E635]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
      </svg>
    );
  }
  if (kind === 'clock') {
    return (
      <svg viewBox="0 0 24 24" className="w-6 h-6 text-[#A3E635]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="w-6 h-6 text-[#A3E635]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m17 2 4 4-4 4" />
      <path d="M3 11V9a4 4 0 0 1 4-4h14" />
      <path d="m7 22-4-4 4-4" />
      <path d="M21 13v2a4 4 0 0 1-4 4H3" />
    </svg>
  );
}

function CheckMarkIcon({className = 'w-5 h-5'}: {className?: string}) {
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function CrossCircleIcon({className = 'w-5 h-5'}: {className?: string}) {
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="m15 9-6 6M9 9l6 6" />
    </svg>
  );
}

function DownloadSvgIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

function ShieldSvgIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0 text-[#FBBF24]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      <path d="M12 8v4M12 16h.01" />
    </svg>
  );
}

function ChevronSvgIcon({open}: {open: boolean}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`w-5 h-5 shrink-0 text-[#A8B5C9] transition-transform duration-200 ${open ? 'rotate-180 text-[#A3E635]' : ''}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

function PhoneFrame({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <figure className="flex flex-col gap-3 w-full max-w-[300px] mx-auto">
      <div className="rounded-[28px] bg-[#0B1222] border-2 border-[#334155] p-3 shadow-2xl shadow-black/40">
        <div className="w-20 h-1.5 rounded-full bg-[#334155] mx-auto mb-3" aria-hidden="true" />
        <div className="rounded-[18px] bg-[#0F172A] border border-[#1E293B] p-4 min-h-[290px] flex flex-col justify-between gap-4">
          {children}
        </div>
      </div>
      <figcaption className="text-center text-base font-medium text-[#A8B5C9]">
        {label}
      </figcaption>
    </figure>
  );
}

export function LandingScreen() {
  const [country, setCountry] = useState<string>('');
  const [field, setField] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [savedInterest, setSavedInterest] = useState<SavedInterest | null>(() => readSavedInterest());
  const [openFaqId, setOpenFaqId] = useState<string | null>('offline');
  const [apkNoticeVisible, setApkNoticeVisible] = useState(false);
  const [infoModal, setInfoModal] = useState<'privacy' | 'contact' | null>(null);

  const openApp = () => {
    navigate('/connexion');
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({behavior: 'smooth', block: 'start'});
    }
  };

  const handleInterestSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!country || !field) {
      setFormError('Choisis ton pays et ta filière avant de valider.');
      return;
    }
    setFormError(null);
    const next: SavedInterest = {country, field};
    writeSavedInterest(next);
    setSavedInterest(next);
  };

  const handleResetInterest = () => {
    writeSavedInterest(null);
    setSavedInterest(null);
    setFormError(null);
  };

  return (
    <div
      data-theme="dark"
      className="min-h-screen bg-[#0F172A] text-[#F1F5F9] font-sans antialiased selection:bg-[#A3E635] selection:text-[#0F172A]"
    >
      {/* 1. Sticky Header */}
      <header className="sticky top-0 z-40 bg-[#0F172A]/95 backdrop-blur-sm border-b border-[#1E293B]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-[72px] flex items-center justify-between gap-4">
          <a
            href="#/landing"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({top: 0, behavior: 'smooth'});
            }}
            className="flex items-center gap-2.5 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#A3E635]"
          >
            <LumoLogoMark size={36} />
            <span className="text-xl font-bold tracking-tight text-[#F1F5F9]">Lumo</span>
          </a>

          <nav aria-label="Navigation principale" className="hidden md:flex items-center gap-7 text-base text-[#A8B5C9]">
            <button
              type="button"
              onClick={() => scrollToSection('comment-ca-marche')}
              className="hover:text-[#F1F5F9] transition-colors rounded-md py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#A3E635]"
            >
              Comment ça marche
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('apercu')}
              className="hover:text-[#F1F5F9] transition-colors rounded-md py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#A3E635]"
            >
              Aperçu
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('offres')}
              className="hover:text-[#F1F5F9] transition-colors rounded-md py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#A3E635]"
            >
              Offres
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('faq')}
              className="hover:text-[#F1F5F9] transition-colors rounded-md py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#A3E635]"
            >
              FAQ
            </button>
          </nav>

          <button
            type="button"
            onClick={openApp}
            className="min-h-[48px] px-5 rounded-xl bg-[#A3E635] text-[#0F172A] font-bold text-base hover:bg-[#bef264] active:translate-y-[1px] transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F1F5F9]"
          >
            Commencer
          </button>
        </div>
      </header>

      <main className="overflow-x-hidden">
        {/* 2. Hero */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 pb-14 md:pt-16 md:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-7 flex flex-col gap-5">
              <p className="text-base font-medium text-[#A3E635]">
                Pour les étudiants francophones d&apos;Afrique de l&apos;Ouest
              </p>
              <h1 className="text-[32px] leading-[1.15] sm:text-5xl sm:leading-[1.1] font-extrabold tracking-tight text-[#F1F5F9] text-balance">
                Apprends l&apos;anglais de ta filière
              </h1>
              <p className="text-lg sm:text-xl leading-7 sm:leading-8 text-[#A8B5C9] max-w-xl">
                Des leçons de 5 minutes, même sans internet
              </p>

              <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch gap-3 pt-2">
                <button
                  type="button"
                  onClick={openApp}
                  className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-xl bg-[#A3E635] text-[#0F172A] font-bold text-base hover:bg-[#bef264] active:translate-y-[1px] transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F1F5F9]"
                >
                  Continuer sur le navigateur
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('installer-android')}
                  className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-xl bg-transparent border-2 border-[#94A3B8] text-[#F1F5F9] font-semibold text-base hover:bg-[#1E293B] hover:border-[#F1F5F9] transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A3E635] inline-flex items-center justify-center gap-2"
                >
                  <DownloadSvgIcon />
                  <span>Télécharger l&apos;application</span>
                </button>
              </div>

              <p className="text-base text-[#A8B5C9]">
                Gratuit pour commencer. Sans publicité.
              </p>
            </div>

            <div className="lg:col-span-5">
              <PhoneFrame label="Carte de vocabulaire hors ligne">
                <div className="flex items-center justify-between text-base text-[#A8B5C9]">
                  <span>Anglais général</span>
                  <span>Nouveau mot</span>
                </div>

                <div className="rounded-2xl bg-[#312E81] p-5 flex flex-col gap-3">
                  <p className="text-3xl font-extrabold text-[#F1F5F9] tracking-tight">
                    deadline
                  </p>
                  <p className="text-base font-medium text-[#A8B5C9]">
                    /ˈdedlaɪn/ · nom
                  </p>
                  <div className="h-px bg-[#4338CA]" aria-hidden="true" />
                  <p className="text-lg font-bold text-[#A3E635]">
                    date limite
                  </p>
                  <p className="text-base text-[#F1F5F9] leading-6">
                    The <strong className="font-bold text-[#A3E635]">deadline</strong> for the assignment is Friday.
                  </p>
                  <p className="text-base text-[#CBD5E1] leading-6">
                    La date limite du devoir est vendredi.
                  </p>
                </div>

                <div className="min-h-[48px] rounded-xl bg-[#A3E635] text-[#0F172A] font-bold text-base flex items-center justify-center">
                  Mot suivant
                </div>
              </PhoneFrame>
            </div>
          </div>
        </section>

        {/* 3. Comment ça marche */}
        <section id="comment-ca-marche" className="bg-[#1E293B]/60 border-y border-[#1E293B] py-14 md:py-20 scroll-mt-[72px]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col gap-8">
            <div className="flex flex-col gap-2 max-w-2xl">
              <h2 className="text-2xl sm:text-4xl font-extrabold text-[#F1F5F9] tracking-tight">
                Comment ça marche
              </h2>
              <p className="text-base sm:text-lg text-[#A8B5C9]">
                Un rythme simple conçu pour les emplois du temps chargés à l&apos;université.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {LANDING_STEPS.map((step) => (
                <article
                  key={step.number}
                  className="rounded-2xl bg-[#1E293B] border border-[#334155] p-6 flex flex-col gap-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="w-12 h-12 rounded-xl bg-[#312E81] flex items-center justify-center">
                      <StepIcon kind={step.icon} />
                    </span>
                    <span className="text-base font-bold text-[#A8B5C9] tabular-nums">
                      {step.number}
                    </span>
                  </div>
                  <h3 className="text-xl font-bold text-[#F1F5F9]">{step.title}</h3>
                  <p className="text-base text-[#A8B5C9] leading-6">{step.description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 4. Un aperçu */}
        <section id="apercu" className="max-w-6xl mx-auto px-4 sm:px-6 py-14 md:py-20 scroll-mt-[72px] flex flex-col gap-10">
          <div className="flex flex-col gap-2 max-w-2xl">
            <h2 className="text-2xl sm:text-4xl font-extrabold text-[#F1F5F9] tracking-tight">
              Un aperçu
            </h2>
            <p className="text-base sm:text-lg text-[#A8B5C9]">
              Découvre les écrans réels de Lumo avec trois mots du parcours :{' '}
              <span className="text-[#F1F5F9] font-semibold">deadline</span>,{' '}
              <span className="text-[#F1F5F9] font-semibold">lecturer</span> et{' '}
              <span className="text-[#F1F5F9] font-semibold">compiler</span>.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-start">
            {/* Mockup 1: New word card */}
            <PhoneFrame label="1. Nouveau mot">
              <div className="flex items-center justify-between text-base text-[#A8B5C9]">
                <span>Université</span>
                <span>1 / [nombre réel]</span>
              </div>
              <div className="rounded-2xl bg-[#1E293B] border border-[#334155] p-4 flex flex-col gap-2.5">
                <p className="text-2xl font-extrabold text-[#F1F5F9]">deadline</p>
                <p className="text-base text-[#A8B5C9]">/ˈdedlaɪn/</p>
                <p className="text-lg font-bold text-[#A3E635]">date limite</p>
                <p className="text-base text-[#F1F5F9] leading-6">
                  The deadline for the assignment is Friday.
                </p>
                <p className="text-base text-[#A8B5C9] leading-6">
                  Date avant laquelle un travail doit être rendu.
                </p>
              </div>
              <div className="min-h-[48px] rounded-xl bg-[#312E81] text-[#F1F5F9] font-semibold text-base flex items-center justify-center">
                J&apos;ai compris
              </div>
            </PhoneFrame>

            {/* Mockup 2: Quiz question */}
            <PhoneFrame label="2. Question de quiz">
              <div className="flex items-center justify-between text-base text-[#A8B5C9]">
                <span>Quiz rapide</span>
                <span>Choix multiple</span>
              </div>
              <div className="flex flex-col gap-3">
                <p className="text-lg font-bold text-[#F1F5F9] leading-6">
                  Que signifie « lecturer » ?
                </p>
                <div className="flex flex-col gap-2">
                  <div className="rounded-xl bg-[#1E293B] border border-[#334155] px-3 py-2.5 text-base text-[#A8B5C9]">
                    bibliothèque
                  </div>
                  <div className="rounded-xl bg-[#0F2A1E] border-2 border-[#4ADE80] px-3 py-2.5 text-base font-bold text-[#F1F5F9] flex items-center justify-between gap-2">
                    <span>chargé de cours</span>
                    <CheckMarkIcon className="w-5 h-5 text-[#4ADE80]" />
                  </div>
                  <div className="rounded-xl bg-[#1E293B] border border-[#334155] px-3 py-2.5 text-base text-[#A8B5C9]">
                    emploi du temps
                  </div>
                </div>
              </div>
              <div className="rounded-xl bg-[#0F2A1E] px-3 py-2 text-base font-semibold text-[#4ADE80] flex items-center gap-2">
                <CheckMarkIcon className="w-4 h-4" />
                <span>Bonne réponse</span>
              </div>
            </PhoneFrame>

            {/* Mockup 3: Progress screen */}
            <PhoneFrame label="3. Ta progression">
              <div className="flex items-center justify-between text-base text-[#A8B5C9]">
                <span>Progression</span>
                <span>Hors ligne</span>
              </div>
              <div className="rounded-2xl bg-[#312E81] p-4 flex flex-col gap-2">
                <p className="text-base text-[#CBD5E1]">Mots appris</p>
                <p className="text-xl font-extrabold text-[#F1F5F9]">[nombre réel]</p>
                <div
                  className="w-full h-2.5 rounded-full bg-[#0F172A]/60 border border-[#6366F1]/40"
                  aria-hidden="true"
                />
                <p className="text-base text-[#CBD5E1]">
                  Série : [nombre réel] jours
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <p className="text-base font-semibold text-[#F1F5F9]">Derniers mots vus</p>
                {RECENT_WORDS_PREVIEW.map((w) => (
                  <div
                    key={w.termEn}
                    className="rounded-xl bg-[#1E293B] px-3 py-2 flex items-center justify-between gap-2 text-base"
                  >
                    <span className="font-semibold text-[#F1F5F9]">{w.termEn}</span>
                    <span className="text-[#A8B5C9] text-right">{w.termFr}</span>
                  </div>
                ))}
              </div>
            </PhoneFrame>
          </div>
        </section>

        {/* 5. Gratuit et Lumo Plus */}
        <section id="offres" className="max-w-6xl mx-auto px-4 sm:px-6 pb-14 md:pb-20 scroll-mt-[72px] flex flex-col gap-8">
          <div className="flex flex-col gap-2 max-w-2xl">
            <h2 className="text-2xl sm:text-4xl font-extrabold text-[#F1F5F9] tracking-tight">
              Gratuit et Lumo Plus
            </h2>
            <p className="text-base sm:text-lg text-[#A8B5C9]">
              Commence sans frais et progresse à ton rythme.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
            {/* Free Card */}
            <article className="rounded-2xl bg-[#1E293B] border border-[#334155] p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="flex flex-col gap-4">
                <div>
                  <p className="text-base font-semibold text-[#A8B5C9]">Gratuit</p>
                  <h3 className="text-2xl sm:text-3xl font-extrabold text-[#F1F5F9] mt-1">
                    Anglais général
                  </h3>
                </div>
                <p className="text-base text-[#A8B5C9] leading-6">
                  Le vocabulaire essentiel de la vie universitaire, du quotidien et du travail.
                </p>
                <ul className="flex flex-col gap-3 text-base text-[#F1F5F9]">
                  <li className="flex items-start gap-3">
                    <CheckMarkIcon className="w-5 h-5 text-[#4ADE80] mt-0.5" />
                    <span>[nombre réel] mots d&apos;anglais général</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <CheckMarkIcon className="w-5 h-5 text-[#4ADE80] mt-0.5" />
                    <span>Fonctionne hors ligne sur mobile et navigateur</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <CheckMarkIcon className="w-5 h-5 text-[#4ADE80] mt-0.5" />
                    <span>Répétitions espacées et suivi de progression</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <CheckMarkIcon className="w-5 h-5 text-[#4ADE80] mt-0.5" />
                    <span>Sans publicité</span>
                  </li>
                </ul>
              </div>
              <button
                type="button"
                onClick={openApp}
                className="min-h-[48px] w-full px-6 py-3 rounded-xl bg-transparent border-2 border-[#94A3B8] text-[#F1F5F9] font-bold text-base hover:bg-[#0F172A] hover:border-[#F1F5F9] transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A3E635]"
              >
                Commencer gratuitement
              </button>
            </article>

            {/* Plus Card (NO price, NO payment methods) */}
            <article className="rounded-2xl bg-[#312E81] border-2 border-[#6366F1]/50 p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="flex flex-col gap-4">
                <div>
                  <p className="text-base font-semibold text-[#A3E635]">Lumo Plus</p>
                  <h3 className="text-2xl sm:text-3xl font-extrabold text-[#F1F5F9] mt-1">
                    L&apos;anglais de ta filière
                  </h3>
                </div>
                <p className="text-base font-semibold text-[#F1F5F9]">
                  Lumo Plus arrive bientôt
                </p>
                <p className="text-base text-[#CBD5E1] leading-6">
                  Tout le vocabulaire technique de tes études, organisé par thème et module.
                </p>
                <ul className="flex flex-col gap-3 text-base text-[#F1F5F9]">
                  <li className="flex items-start gap-3">
                    <CheckMarkIcon className="w-5 h-5 text-[#A3E635] mt-0.5" />
                    <span>Informatique en premier ([nombre réel] mots)</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <CheckMarkIcon className="w-5 h-5 text-[#A3E635] mt-0.5" />
                    <span>Santé et Finance / comptabilité ensuite</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <CheckMarkIcon className="w-5 h-5 text-[#A3E635] mt-0.5" />
                    <span>Révision ciblée des points faibles</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <CheckMarkIcon className="w-5 h-5 text-[#A3E635] mt-0.5" />
                    <span>Téléchargement hors ligne en Wi-Fi</span>
                  </li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => scrollToSection('filiere-bientot')}
                className="min-h-[48px] w-full px-6 py-3 rounded-xl bg-[#A3E635] text-[#0F172A] font-bold text-base hover:bg-[#bef264] active:translate-y-[1px] transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F1F5F9]"
              >
                Préviens-moi
              </button>
            </article>
          </div>
        </section>

        {/* 6. Ta filière arrive bientôt */}
        <section id="filiere-bientot" className="max-w-6xl mx-auto px-4 sm:px-6 pb-14 md:pb-20 scroll-mt-[72px]">
          <div className="rounded-3xl bg-[#312E81] p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 flex flex-col gap-3">
              <h2 className="text-2xl sm:text-4xl font-extrabold text-[#F1F5F9] tracking-tight">
                Ta filière arrive bientôt
              </h2>
              <p className="text-base sm:text-lg text-[#CBD5E1] leading-7">
                Dis-nous d&apos;où tu étudies et ce que tu étudies pour prioriser les prochains parcours.
              </p>
              <p className="text-base text-[#CBD5E1]">
                Aucun e-mail ni numéro de téléphone demandé.
              </p>
            </div>

            <div className="lg:col-span-6">
              {savedInterest ? (
                <div
                  role="status"
                  className="rounded-2xl bg-[#0F2A1E] border-2 border-[#4ADE80] p-6 flex flex-col gap-4"
                >
                  <div className="flex items-center gap-3 text-[#4ADE80]">
                    <CheckMarkIcon className="w-6 h-6" />
                    <h3 className="text-xl font-bold text-[#F1F5F9]">C&apos;est noté</h3>
                  </div>
                  <p className="text-base text-[#F1F5F9] leading-6">
                    Intérêt enregistré sur cet appareil pour{' '}
                    <strong>{savedInterest.field}</strong> ({savedInterest.country}).
                    Merci de nous aider à prioriser les prochains modules.
                  </p>
                  <button
                    type="button"
                    onClick={handleResetInterest}
                    className="self-start min-h-[48px] px-4 rounded-xl border border-[#94A3B8] text-[#F1F5F9] font-semibold text-base hover:bg-[#1E293B] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A3E635]"
                  >
                    Modifier mon choix
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={handleInterestSubmit}
                  noValidate
                  className="rounded-2xl bg-[#0F172A] border border-[#334155] p-5 sm:p-6 flex flex-col gap-4"
                >
                  <div className="flex flex-col gap-2">
                    <label htmlFor="landing-country" className="text-base font-semibold text-[#F1F5F9]">
                      Pays
                    </label>
                    <select
                      id="landing-country"
                      value={country}
                      onChange={(e) => {
                        setCountry(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      aria-invalid={Boolean(formError && !country)}
                      className={`min-h-[48px] w-full rounded-xl bg-[#1E293B] text-[#F1F5F9] text-base px-4 border-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A3E635] ${
                        formError && !country ? 'border-[#F87171]' : 'border-[#94A3B8]'
                      }`}
                    >
                      <option value="">Sélectionne ton pays</option>
                      {LANDING_COUNTRIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col gap-2">
                    <label htmlFor="landing-field" className="text-base font-semibold text-[#F1F5F9]">
                      Filière
                    </label>
                    <select
                      id="landing-field"
                      value={field}
                      onChange={(e) => {
                        setField(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      aria-invalid={Boolean(formError && !field)}
                      className={`min-h-[48px] w-full rounded-xl bg-[#1E293B] text-[#F1F5F9] text-base px-4 border-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A3E635] ${
                        formError && !field ? 'border-[#F87171]' : 'border-[#94A3B8]'
                      }`}
                    >
                      <option value="">Sélectionne ta filière</option>
                      {LANDING_FIELDS.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </div>

                  {formError && (
                    <div
                      role="alert"
                      className="rounded-xl bg-[#2A1215] border border-[#F87171] px-4 py-3 flex items-center gap-2.5 text-base text-[#F1F5F9]"
                    >
                      <CrossCircleIcon className="w-5 h-5 text-[#F87171]" />
                      <span>{formError}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    className="min-h-[48px] w-full px-6 py-3 rounded-xl bg-[#A3E635] text-[#0F172A] font-bold text-base hover:bg-[#bef264] active:translate-y-[1px] transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F1F5F9]"
                  >
                    Préviens-moi
                  </button>
                </form>
              )}
            </div>
          </div>
        </section>

        {/* 7. Installer l'application Android */}
        <section id="installer-android" className="bg-[#1E293B]/60 border-y border-[#1E293B] py-14 md:py-20 scroll-mt-[72px]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col gap-8">
            <div className="flex flex-col gap-2 max-w-2xl">
              <h2 className="text-2xl sm:text-4xl font-extrabold text-[#F1F5F9] tracking-tight">
                Installer l&apos;application Android
              </h2>
              <p className="text-base sm:text-lg text-[#A8B5C9]">
                Lumo s&apos;installe en quatre étapes simples, directement sur ton téléphone Android.
              </p>
            </div>

            <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {INSTALL_STEPS.map((step) => (
                <li
                  key={step.number}
                  className="rounded-2xl bg-[#1E293B] border border-[#334155] p-5 flex flex-col gap-3"
                >
                  <span className="w-10 h-10 rounded-xl bg-[#312E81] text-[#A3E635] font-extrabold text-lg flex items-center justify-center tabular-nums">
                    {step.number}
                  </span>
                  <h3 className="text-lg font-bold text-[#F1F5F9]">{step.title}</h3>
                  <p className="text-base text-[#A8B5C9] leading-6">{step.description}</p>
                </li>
              ))}
            </ol>

            <div className="rounded-2xl bg-[#0F172A] border border-[#94A3B8] p-5 flex items-start gap-3 max-w-3xl">
              <ShieldSvgIcon />
              <p className="text-base text-[#F1F5F9] leading-6">
                <strong>À propos du message « source inconnue » :</strong> Android affiche cet
                avertissement pour toute application installée hors du Play Store. Lumo est une
                application éducative sans publicité et tu peux retirer cette autorisation après
                l&apos;installation.
              </p>
            </div>

            <div className="flex flex-col items-start gap-3">
              <button
                type="button"
                onClick={() => setApkNoticeVisible(true)}
                className="min-h-[48px] px-6 py-3 rounded-xl bg-[#A3E635] text-[#0F172A] font-bold text-base hover:bg-[#bef264] active:translate-y-[1px] transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F1F5F9] inline-flex items-center gap-2"
              >
                <DownloadSvgIcon />
                <span>Télécharger l&apos;APK</span>
              </button>
              {apkNoticeVisible && (
                <p
                  role="status"
                  className="text-base text-[#A8B5C9] rounded-xl bg-[#0F172A] border border-[#334155] px-4 py-3"
                >
                  Le lien direct vers l&apos;APK sera publié ici ([lien APK à configurer]). En attendant, utilise{' '}
                  <button
                    type="button"
                    onClick={openApp}
                    className="underline text-[#A3E635] font-semibold cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A3E635]"
                  >
                    la version navigateur
                  </button>
                  .
                </p>
              )}
            </div>
          </div>
        </section>

        {/* 8. FAQ Accordion */}
        <section id="faq" className="max-w-4xl mx-auto px-4 sm:px-6 py-14 md:py-20 scroll-mt-[72px] flex flex-col gap-8">
          <h2 className="text-2xl sm:text-4xl font-extrabold text-[#F1F5F9] tracking-tight">
            Questions fréquentes
          </h2>

          <div className="flex flex-col gap-3">
            {LANDING_FAQ_ITEMS.map((item) => {
              const isOpen = openFaqId === item.id;
              return (
                <div
                  key={item.id}
                  className="rounded-2xl bg-[#1E293B] border border-[#334155] overflow-hidden"
                >
                  <h3>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={`faq-panel-${item.id}`}
                      onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                      className="w-full min-h-[56px] px-5 py-4 flex items-center justify-between gap-4 text-left text-base sm:text-lg font-bold text-[#F1F5F9] hover:bg-[#263449] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#A3E635]"
                    >
                      <span>{item.question}</span>
                      <ChevronSvgIcon open={isOpen} />
                    </button>
                  </h3>
                  {isOpen && (
                    <div
                      id={`faq-panel-${item.id}`}
                      className="px-5 pb-5 text-base text-[#A8B5C9] leading-7 border-t border-[#334155] pt-4"
                    >
                      {item.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* States reference set requested by prompt */}
        <section aria-label="États d'interface" className="max-w-6xl mx-auto px-4 sm:px-6 pb-14">
          <div className="rounded-2xl bg-[#1E293B]/60 border border-[#334155] p-5 sm:p-6 flex flex-col gap-5">
            <h2 className="text-lg font-bold text-[#F1F5F9]">États d&apos;interface</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-start">
              <div className="flex flex-col gap-2">
                <span className="text-base text-[#A8B5C9]">Bouton survolé</span>
                <div className="min-h-[48px] px-4 rounded-xl bg-[#bef264] text-[#0F172A] font-bold text-base flex items-center justify-center">
                  Commencer
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <span className="text-base text-[#A8B5C9]">Anneau de focus</span>
                <div className="min-h-[48px] px-4 rounded-xl bg-[#A3E635] text-[#0F172A] font-bold text-base flex items-center justify-center outline-2 outline-offset-3 outline-[#F1F5F9]">
                  Commencer
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <span className="text-base text-[#A8B5C9]">Erreur de formulaire</span>
                <div className="min-h-[48px] px-3.5 py-2.5 rounded-xl bg-[#2A1215] border-2 border-[#F87171] text-[#F1F5F9] text-base flex items-center gap-2">
                  <CrossCircleIcon className="w-5 h-5 text-[#F87171]" />
                  <span>Choix requis</span>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <span className="text-base text-[#A8B5C9]">Succès de formulaire</span>
                <div className="min-h-[48px] px-3.5 py-2.5 rounded-xl bg-[#0F2A1E] border-2 border-[#4ADE80] text-[#F1F5F9] text-base flex items-center gap-2">
                  <CheckMarkIcon className="w-5 h-5 text-[#4ADE80]" />
                  <span>C&apos;est noté</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 9. Footer */}
      <footer className="border-t border-[#1E293B] bg-[#0B1222]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <LumoLogoMark size={28} />
              <span className="text-base font-bold text-[#F1F5F9]">© Lumo</span>
            </div>
            <div className="flex flex-wrap items-center gap-6 text-base text-[#A8B5C9]">
              <button
                type="button"
                onClick={() => setInfoModal('privacy')}
                className="min-h-[44px] hover:text-[#F1F5F9] transition-colors cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#A3E635]"
              >
                Confidentialité
              </button>
              <button
                type="button"
                onClick={() => setInfoModal('contact')}
                className="min-h-[44px] hover:text-[#F1F5F9] transition-colors cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#A3E635]"
              >
                Contact
              </button>
            </div>
          </div>
          <p className="text-base text-[#A8B5C9]">
            Contenu éducatif : il ne remplace ni un avis médical ni un conseil financier.
          </p>
        </div>
      </footer>

      {/* Simple accessible dialog for Confidentialité / Contact */}
      {infoModal && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="landing-modal-title"
          onClick={() => setInfoModal(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#1E293B] border border-[#94A3B8] p-6 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="landing-modal-title" className="text-xl font-bold text-[#F1F5F9]">
              {infoModal === 'privacy' ? 'Confidentialité' : 'Contact'}
            </h2>
            <p className="text-base text-[#A8B5C9] leading-6">
              {infoModal === 'privacy'
                ? "Lumo ne vend aucune donnée et n'affiche aucune publicité. Le formulaire de filière n'enregistre ni e-mail ni numéro de téléphone."
                : 'Pour toute question ou signalement, utilise le contact officiel de Lumo : [contact à configurer].'}
            </p>
            <button
              type="button"
              onClick={() => setInfoModal(null)}
              className="min-h-[48px] w-full rounded-xl bg-[#A3E635] text-[#0F172A] font-bold text-base hover:bg-[#bef264] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F1F5F9]"
            >
              Fermer
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
