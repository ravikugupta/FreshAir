import { useEffect, useRef } from 'react';
import { Loader2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { HouseholdProfile } from '../types/airQuality.ts';

interface HouseholdModalProps {
  open: boolean;
  profile: HouseholdProfile;
  isGenerating: boolean;
  onClose: () => void;
  onProfileChange: (next: HouseholdProfile) => void;
  onSubmit: () => void;
}

export function HouseholdModal({
  open,
  profile,
  isGenerating,
  onClose,
  onProfileChange,
  onSubmit,
}: HouseholdModalProps) {
  const cityRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => cityRef.current?.focus(), 100);
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="household-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/35"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.98, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-2xl bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 shadow-xl"
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <h2
                  id="household-modal-title"
                  className="font-display text-lg font-bold text-slate-900"
                >
                  Customize Location &amp; Household Setup
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tailor FreshAir recommendations to your city, home appliances, and airway sensitivity.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close household setup"
                className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                onClose();
                onSubmit();
              }}
              className="mt-5 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="modal-city"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    City
                  </label>
                  <input
                    ref={cityRef}
                    id="modal-city"
                    type="text"
                    required
                    value={profile.city}
                    onChange={(e) =>
                      onProfileChange({ ...profile, city: e.target.value })
                    }
                    placeholder="e.g., Salt Lake City, Lahore, Beijing"
                    className="w-full h-10 px-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                  />
                </div>
                <div>
                  <label
                    htmlFor="modal-neighborhood"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Neighborhood or District
                  </label>
                  <input
                    id="modal-neighborhood"
                    type="text"
                    value={profile.neighborhood}
                    onChange={(e) =>
                      onProfileChange({
                        ...profile,
                        neighborhood: e.target.value,
                      })
                    }
                    placeholder="Optional"
                    className="w-full h-10 px-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label
                    htmlFor="modal-household"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Household
                  </label>
                  <select
                    id="modal-household"
                    value={profile.householdType}
                    onChange={(e) =>
                      onProfileChange({
                        ...profile,
                        householdType: e.target.value as HouseholdProfile['householdType'],
                      })
                    }
                    className="w-full h-10 px-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                  >
                    <option value="family-kids">Family with Kids</option>
                    <option value="multi-gen">Multi-Gen + Seniors</option>
                    <option value="couple-pets">Couple / Pets</option>
                    <option value="solo-apartment">Apartment Resident</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="modal-heating"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Primary Heating
                  </label>
                  <select
                    id="modal-heating"
                    value={profile.heatingSource}
                    onChange={(e) =>
                      onProfileChange({
                        ...profile,
                        heatingSource: e.target.value as HouseholdProfile['heatingSource'],
                      })
                    }
                    className="w-full h-10 px-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                  >
                    <option value="gas-furnace">Gas Furnace</option>
                    <option value="wood-stove">Wood / Pellet Stove</option>
                    <option value="district-radiator">Central Radiator</option>
                    <option value="electric-heatpump">Electric Heat Pump</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="modal-cooking"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Cooking Fuel
                  </label>
                  <select
                    id="modal-cooking"
                    value={profile.cookingFuel}
                    onChange={(e) =>
                      onProfileChange({
                        ...profile,
                        cookingFuel: e.target.value as HouseholdProfile['cookingFuel'],
                      })
                    }
                    className="w-full h-10 px-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                  >
                    <option value="gas-stove">Natural Gas Stove</option>
                    <option value="biomass-lpg">LPG / Solid Fuel</option>
                    <option value="electric-coil">Electric Coil</option>
                    <option value="induction">Induction Cooktop</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label
                    htmlFor="modal-commute"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Daily Commute
                  </label>
                  <select
                    id="modal-commute"
                    value={profile.commuteMode}
                    onChange={(e) =>
                      onProfileChange({
                        ...profile,
                        commuteMode: e.target.value as HouseholdProfile['commuteMode'],
                      })
                    }
                    className="w-full h-10 px-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                  >
                    <option value="solo-car">Solo Car Driving</option>
                    <option value="carpool">Shared Carpool</option>
                    <option value="transit-walk">Transit &amp; Walk</option>
                    <option value="ebike-scooter">E-Bike / Scooter</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="modal-sensitivity"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Airway Sensitivity
                  </label>
                  <select
                    id="modal-sensitivity"
                    value={profile.sensitivity}
                    onChange={(e) =>
                      onProfileChange({
                        ...profile,
                        sensitivity: e.target.value as HouseholdProfile['sensitivity'],
                      })
                    }
                    className="w-full h-10 px-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                  >
                    <option value="standard">General Protection</option>
                    <option value="asthma-pediatric">Asthma / Children</option>
                    <option value="senior-cardiac">Older Adults / Cardiac</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="modal-severity"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Smog Conditions
                  </label>
                  <select
                    id="modal-severity"
                    value={profile.smogSeverity}
                    onChange={(e) =>
                      onProfileChange({
                        ...profile,
                        smogSeverity: e.target.value as HouseholdProfile['smogSeverity'],
                      })
                    }
                    className="w-full h-10 px-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                  >
                    <option value="moderate">Moderate Winter Haze</option>
                    <option value="unhealthy">Unhealthy Smog</option>
                    <option value="severe-inversion">Severe Inversion Episode</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isGenerating}
                  className="inline-flex items-center gap-2 px-5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer disabled:opacity-60"
                >
                  {isGenerating && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  )}
                  <span>Generate Tailored Plan</span>
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
