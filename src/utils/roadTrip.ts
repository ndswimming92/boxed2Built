import { findTown, HOME_TOWN, type Town } from '../data/tennesseeTowns.ts';
import type { CityVisit } from './yearInReview.ts';

/** The year as one drive: out from home, through every city in the order it was first worked in, and back. */

export interface RoadTripStop {
  town: Town;
  /** null for the drive home at the end, which is not a visit. */
  visit: CityVisit | null;
}

export interface RoadTrip {
  home: Town;
  stops: RoadTripStop[];
  /** Cities with no known place on the map. Said out loud rather than quietly dropped. */
  unmapped: string[];
}

/** null when there is nowhere to drive: no mapped city other than home. */
export function planRoadTrip(visits: CityVisit[]): RoadTrip | null {
  const stops: RoadTripStop[] = [];
  const unmapped: string[] = [];
  for (const visit of visits) {
    const town = findTown(visit.name);
    if (town) stops.push({ town, visit });
    else unmapped.push(visit.name);
  }
  if (!stops.some(stop => stop.town !== HOME_TOWN)) return null;
  if (stops[stops.length - 1].town !== HOME_TOWN) stops.push({ town: HOME_TOWN, visit: null });
  return { home: HOME_TOWN, stops, unmapped };
}
