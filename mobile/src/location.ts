import * as Location from 'expo-location';
import { isUsableFix } from './reports/model.ts';

export type Point = { lat: number; lng: number };

export const requestLocationPermission = async (): Promise<boolean> =>
  (await Location.requestForegroundPermissionsAsync()).granted;

export const currentPoint = async (): Promise<Point> => {
  const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  if (!isUsableFix(coords)) throw new Error('imprecise_location');
  return { lat: coords.latitude, lng: coords.longitude };
};
