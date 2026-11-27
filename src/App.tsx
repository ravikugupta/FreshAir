import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { AssistantDrawer } from './components/AssistantDrawer.tsx';
import { CommunityPlaybookSection } from './components/CommunityPlaybookSection.tsx';
import { DailyRoutineSection } from './components/DailyRoutineSection.tsx';
import {
  HazardousPushToast,
  type HazardousPushNotification,
} from './components/HazardousPushToast.tsx';
import { HouseholdModal } from './components/HouseholdModal.tsx';
import { ImpactSwapsSection } from './components/ImpactSwapsSection.tsx';
import { IndoorHacksSection } from './components/IndoorHacksSection.tsx';
import { InteractiveMapSection } from './components/InteractiveMapSection.tsx';
import { OverviewTab } from './components/OverviewTab.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import { TopBar, type WorkspaceTab } from './components/TopBar.tsx';
import {
  BASELINE_PLAN,
  CITY_SCENARIOS,
  DEFAULT_ADOPTED_IDS,
} from './data/presets.ts';
import type { AirQualityPlan, HouseholdProfile } from './types/airQuality.ts';
import {
  calculateImpactMetrics,
  createHazardousSimulatedPlan,
  isHazardousAqi,
} from './utils/airCalculations.ts';

const STORAGE_KEY_ADOPTED = 'freshair_adopted_ids_v1';

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantChannel, setAssistantChannel] = useState<'chat' | 'voice'>('chat');
  const [householdModalOpen, setHouseholdModalOpen] = useState(false);
  const [profile, setProfile] = useState<HouseholdProfile>(
    CITY_SCENARIOS[0].profile
  );
  const [plan, setPlan] = useState<AirQualityPlan>(BASELINE_PLAN);
  const [simulatedPlan, setSimulatedPlan] = useState<AirQualityPlan | null>(null);
  const [pushToast, setPushToast] = useState<HazardousPushNotification | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const activePlan = simulatedPlan ?? plan;
  const prevAqiRef = useRef<{ city: string; aqi: number }>({
    city: BASELINE_PLAN.localBriefing.city,
    aqi: BASELINE_PLAN.localBriefing.aqiEstimate,
  });
  const [adoptedIds, setAdoptedIds] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_ADOPTED);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return new Set(parsed);
        }
      }
    } catch {
      // Ignore storage read errors
    }
    return new Set(DEFAULT_ADOPTED_IDS);
  });

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY_ADOPTED,
        JSON.stringify(Array.from(adoptedIds))
      );
    } catch {
      // Ignore storage write errors
    }
  }, [adoptedIds]);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
    };
  }, []);

  const toggleAdopt = useCallback((id: string) => {
    setAdoptedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const requestTailoredPlan = useCallback(
    async (targetProfile: HouseholdProfile) => {
      setIsGenerating(true);
      setErrorMessage(null);
      try {
        const response = await fetch('/api/plan/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ profile: targetProfile }),
        });

        const data = await response.json();
        if (!response.ok) {
          throw new Error(
            data.error || 'Failed to generate tailored air quality plan.'
          );
        }

        const nextPlan = data.plan as AirQualityPlan;
        setSimulatedPlan(null);
        setPlan(nextPlan);

        const starterIds = [
          nextPlan.dailyRoutine[0]?.id,
          nextPlan.indoorHacks[0]?.id,
          nextPlan.sustainableAlternatives[0]?.id,
        ].filter((id): id is string => Boolean(id));
        setAdoptedIds(new Set(starterIds));
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to reach FreshAir planning service.';
        setErrorMessage(msg);
      } finally {
        setIsGenerating(false);
      }
    },
    []
  );

  useEffect(() => {
    const { city, aqiEstimate, aqiCategory, pm25EstimateUg } =
      activePlan.localBriefing;
    const prev = prevAqiRef.current;
    const isNowHazardous = isHazardousAqi(aqiEstimate, aqiCategory);
    const shiftedIntoHazardous =
      isNowHazardous &&
      (prev.city !== city || prev.aqi < 300 || Boolean(simulatedPlan));

    if (shiftedIntoHazardous) {
      setPushToast({
        id: `push-${Date.now()}`,
        city,
        previousAqi: prev.city === city ? prev.aqi : null,
        currentAqi: aqiEstimate,
        pm25Ug: pm25EstimateUg,
        isSimulated: Boolean(simulatedPlan),
      });
    }

    prevAqiRef.current = { city, aqi: aqiEstimate };
  }, [activePlan, simulatedPlan]);

  const handleSimulateHazardous = useCallback(() => {
    setSimulatedPlan(createHazardousSimulatedPlan(plan));
  }, [plan]);

  const handleResetSimulation = useCallback(() => {
    setSimulatedPlan(null);
    setPushToast(null);
  }, []);

  const handleSelectCity = useCallback(
    (option: {
      city: string;
      neighborhood?: string;
      smogSeverity?: HouseholdProfile['smogSeverity'];
      presetProfile?: HouseholdProfile;
    }) => {
      const nextProfile: HouseholdProfile = option.presetProfile
        ? option.presetProfile
        : {
            ...profile,
            city: option.city,
            neighborhood: option.neighborhood ?? '',
            smogSeverity: option.smogSeverity ?? profile.smogSeverity,
          };
      setSimulatedPlan(null);
      setPushToast(null);
      setProfile(nextProfile);
      void requestTailoredPlan(nextProfile);
    },
    [profile, requestTailoredPlan]
  );

  const impactMetrics = useMemo(
    () => calculateImpactMetrics(activePlan, adoptedIds),
    [activePlan, adoptedIds]
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen lg:h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row lg:overflow-hidden">
        <a
          href="#main-workspace"
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:bg-teal-700 focus:text-white focus:rounded-lg focus:text-sm focus:font-medium"
        >
          Skip to workspace
        </a>

        <Sidebar
          activeTab={activeTab}
          profile={profile}
          adoptedCount={impactMetrics.adoptedCount}
          onSelectTab={setActiveTab}
          onEditHousehold={() => setHouseholdModalOpen(true)}
          onOpenAssistant={() => {
            setAssistantChannel('chat');
            setAssistantOpen(true);
          }}
          onOpenVoice={() => {
            setAssistantChannel('voice');
            setAssistantOpen(true);
          }}
        />

        <div className="flex-1 flex flex-col min-w-0 lg:overflow-hidden">
          {mapsQuotaExceeded && (
            <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
              <span>
                Google Maps Platform quota reached. If you are the app owner, visit{' '}
                <a
                  href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline font-semibold text-amber-950 hover:text-amber-800"
                >
                  maps developer site
                </a>{' '}
                for instructions to update your account.
              </span>
            </div>
          )}

          <TopBar
            activeTab={activeTab}
            profile={profile}
            aqiEstimate={activePlan.localBriefing.aqiEstimate}
            aqiCategory={activePlan.localBriefing.aqiCategory}
            pm25EstimateUg={activePlan.localBriefing.pm25EstimateUg}
            isGenerating={isGenerating}
            isSimulatedHazardous={Boolean(simulatedPlan)}
            onSelectTab={setActiveTab}
            onSelectCity={handleSelectCity}
            onEditHousehold={() => setHouseholdModalOpen(true)}
            onGeneratePlan={() => void requestTailoredPlan(profile)}
            onOpenAssistant={() => {
              setAssistantChannel('chat');
              setAssistantOpen(true);
            }}
            onSimulateHazardous={handleSimulateHazardous}
            onResetSimulatedHazardous={handleResetSimulation}
          />

          <main
            id="main-workspace"
            className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6"
          >
            {errorMessage && (
              <div
                role="alert"
                className="mb-5 p-3.5 text-sm text-rose-800 bg-rose-50 border border-rose-200 rounded-xl flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{errorMessage}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void requestTailoredPlan(profile)}
                  className="px-3 py-1.5 text-xs font-medium text-rose-900 bg-white border border-rose-300 hover:bg-rose-100 rounded-lg cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            <div
              role="tabpanel"
              id={`panel-${activeTab}`}
              aria-labelledby={`tab-${activeTab}`}
              className="max-w-6xl mx-auto"
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                >
                  {activeTab === 'overview' && (
                    <OverviewTab
                      plan={activePlan}
                      impactMetrics={impactMetrics}
                      isGenerating={isGenerating}
                      onNavigateTab={setActiveTab}
                    />
                  )}

                  {activeTab === 'map' && (
                    <InteractiveMapSection
                      city={profile.city}
                      neighborhood={profile.neighborhood}
                      aqiEstimate={activePlan.localBriefing.aqiEstimate}
                      pm25EstimateUg={activePlan.localBriefing.pm25EstimateUg}
                    />
                  )}

                  {activeTab === 'routine' && (
                    <DailyRoutineSection
                      city={profile.city}
                      routine={activePlan.dailyRoutine}
                      adoptedIds={adoptedIds}
                      onToggleAdopt={toggleAdopt}
                      isGenerating={isGenerating}
                    />
                  )}

                  {activeTab === 'indoor' && (
                    <IndoorHacksSection
                      city={profile.city}
                      hacks={activePlan.indoorHacks}
                      adoptedIds={adoptedIds}
                      onToggleAdopt={toggleAdopt}
                      isGenerating={isGenerating}
                    />
                  )}

                  {activeTab === 'swaps' && (
                    <ImpactSwapsSection
                      alternatives={activePlan.sustainableAlternatives}
                      adoptedIds={adoptedIds}
                      onToggleAdopt={toggleAdopt}
                      unmitigatedIndoorUg={impactMetrics.unmitigatedIndoorUg}
                      projectedIndoorUg={impactMetrics.projectedIndoorUg}
                      isGenerating={isGenerating}
                    />
                  )}

                  {activeTab === 'community' && (
                    <CommunityPlaybookSection
                      city={profile.city}
                      actions={activePlan.communityActions}
                      isGenerating={isGenerating}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </main>
        </div>

        <HouseholdModal
          open={householdModalOpen}
          profile={profile}
          isGenerating={isGenerating}
          onClose={() => setHouseholdModalOpen(false)}
          onProfileChange={setProfile}
          onSubmit={() => void requestTailoredPlan(profile)}
        />

        <AssistantDrawer
          open={assistantOpen}
          initialChannel={assistantChannel}
          onClose={() => setAssistantOpen(false)}
          profile={profile}
          localBriefing={activePlan.localBriefing}
          adoptedSummary={impactMetrics.adoptedLabels}
        />

        <HazardousPushToast
          notification={pushToast}
          onDismiss={() => setPushToast(null)}
          onOpenIndoor={() => {
            setActiveTab('indoor');
            setPushToast(null);
          }}
          onResetSimulation={handleResetSimulation}
        />
      </div>
    </MotionConfig>
  );
}
