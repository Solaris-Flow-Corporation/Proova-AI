const states = new Set('AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' '));

export function validLocation(city: string, state: string) {
  return !!city.trim() && city.trim().length <= 80 && states.has(state.trim().toUpperCase());
}

type SetupBusiness = {
  initialSetupPending?: boolean;
  onboardingDone?: boolean;
  city?: string;
  state?: string;
  testimonialsCount?: number;
};

export function needsInitialSetup(business: SetupBusiness | null, count: number) {
  if (!count) return true;
  if (!business) return false;
  if (business.initialSetupPending != null) return business.initialSetupPending;
  // Primeira empresa criada antes da introdução do marcador.
  return count === 1 && business.onboardingDone === false &&
    !business.city && !business.state && !business.testimonialsCount;
}
