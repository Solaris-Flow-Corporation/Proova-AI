"use server";

import { searchGooglePlaces } from "@/app/actions/maps-actions";
import { reviewLinkFor } from "@/lib/google-place";
import { placeSignature } from "./short-link";

export async function searchQrPlaces(query: string) {
  const places = await searchGooglePlaces(query);
  return places.map(
    (place: {
      name: string;
      place_id: string;
      address: string;
      isMock: boolean;
    }) => ({
      ...place,
      signature: place.isMock
        ? undefined
        : placeSignature(reviewLinkFor(place.place_id), place.name),
    }),
  );
}
