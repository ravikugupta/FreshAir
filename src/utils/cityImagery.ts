export interface CityImageSet {
  regionLabel: string;
  heroSrc: string;
  heroAlt: string;
  commuteSrc: string;
  commuteAlt: string;
  indoorSrc: string;
  indoorAlt: string;
  communitySrc: string;
  communityAlt: string;
}

const BENGALURU_SOUTH_INDIA_IMAGES: CityImageSet = {
  regionLabel: 'Bengaluru & South India',
  heroSrc: '/src/assets/images/hero_bengaluru_sanctuary_1795800619604.jpg',
  heroAlt:
    'Modern Bengaluru apartment living room overlooking misty rain-tree canopy with indoor plants and a quiet HEPA air purifier',
  commuteSrc: '/src/assets/images/commute_bengaluru_metro_1795800620344.jpg',
  commuteAlt:
    'Family walking along a shaded Bengaluru avenue beneath elevated metro tracks in morning winter mist',
  indoorSrc: '/src/assets/images/indoor_india_kitchen_1795800619949.jpg',
  indoorAlt:
    'Modern Indian urban apartment kitchen with induction cooktop, exhaust chimney, and indoor air monitor',
  communitySrc:
    '/src/assets/images/community_bengaluru_courtyard_1795800620872.jpg',
  communityAlt:
    'Multi-generational neighbors gathered in a green Bengaluru apartment courtyard with bicycles',
};

const NORTH_INDIA_SOUTH_ASIA_IMAGES: CityImageSet = {
  regionLabel: 'North India & Indo-Gangetic Plain',
  heroSrc: '/src/assets/images/hero_delhi_sanctuary_1795800621439.jpg',
  heroAlt:
    'Sunlit New Delhi apartment living room during winter smog with sealed double-glazed windows and a HEPA purifier',
  commuteSrc: '/src/assets/images/commute_bengaluru_metro_1795800620344.jpg',
  commuteAlt:
    'Family walking along a tree-lined South Asian urban corridor toward an elevated metro station',
  indoorSrc: '/src/assets/images/indoor_india_kitchen_1795800619949.jpg',
  indoorAlt:
    'Modern urban apartment kitchen with induction cooktop, exhaust chimney hood, and indoor air quality sensor',
  communitySrc:
    '/src/assets/images/community_bengaluru_courtyard_1795800620872.jpg',
  communityAlt:
    'Neighbors in winter sweaters meeting in an urban residential courtyard with commuter bicycles',
};

const TEMPERATE_GLOBAL_IMAGES: CityImageSet = {
  regionLabel: 'Temperate Winter Urban',
  heroSrc: '/src/assets/images/hero_winter_sanctuary_1795798621762.jpg',
  heroAlt:
    'Bright winter apartment living room with double-glazed windows and a white HEPA air purifier overlooking a misty city skyline',
  commuteSrc:
    '/src/assets/images/pillar_low_emission_commute_1795798623425.jpg',
  commuteAlt:
    'Parents and child walking along a tree-lined urban pedestrian path beside a quiet electric tramway',
  indoorSrc: '/src/assets/images/pillar_indoor_air_1795798623418.jpg',
  indoorAlt:
    'Modern apartment kitchen with induction cooktop under an exhaust hood and an indoor air quality monitor',
  communitySrc:
    '/src/assets/images/pillar_community_action_1795798622806.jpg',
  communityAlt:
    'Neighbors in winter knitwear gathered with shared cargo bicycles in a sunlit community courtyard',
};

export function getCityImagery(cityName: string): CityImageSet {
  const normalized = cityName.trim().toLowerCase();

  if (
    normalized.includes('bengaluru') ||
    normalized.includes('bangalore') ||
    normalized.includes('chennai') ||
    normalized.includes('hyderabad') ||
    normalized.includes('pune') ||
    normalized.includes('mumbai') ||
    normalized.includes('kochi') ||
    normalized.includes('mysuru')
  ) {
    return BENGALURU_SOUTH_INDIA_IMAGES;
  }

  if (
    normalized.includes('delhi') ||
    normalized.includes('ncr') ||
    normalized.includes('gurgaon') ||
    normalized.includes('gurugram') ||
    normalized.includes('noida') ||
    normalized.includes('kolkata') ||
    normalized.includes('lahore') ||
    normalized.includes('karachi') ||
    normalized.includes('kathmandu') ||
    normalized.includes('dhaka') ||
    normalized.includes('lucknow') ||
    normalized.includes('jaipur') ||
    normalized.includes('chandigarh')
  ) {
    return NORTH_INDIA_SOUTH_ASIA_IMAGES;
  }

  return TEMPERATE_GLOBAL_IMAGES;
}
