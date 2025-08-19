import * as TaskManager from 'expo-task-manager';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const LOCATION_TASK_NAME = 'BACKGROUND_LOCATION_TASK';
const STORAGE_KEY = 'BG_ROUTE_POINTS';

type BGPoint = { 
  latitude: number; 
  longitude: number; 
  timestamp: number;
  accuracy?: number;
  speed?: number | null;
  heading?: number | null;
};

type LocationUpdateEvent = {
  locations: Location.LocationObject[];
};

// Définir le task (appelé en background)
TaskManager.defineTask(LOCATION_TASK_NAME, async ({ data, error }) => {
  if (error) {
    console.error('Background location task error:', error.message || error);
    return;
  }

  try {
    const locData = data as LocationUpdateEvent;
    const batch = locData.locations ?? [];
    
    if (!batch.length) {
      console.log('Background task: No locations in batch');
      return;
    }

    console.log(`Background task: Processing ${batch.length} location(s)`);

    // Convertir en points avec métadonnées
    const newPoints: BGPoint[] = batch.map((location) => ({
      latitude: location.coords.latitude,
      longitude: location.coords.longitude,
      timestamp: location.timestamp ?? Date.now(),
      accuracy: location.coords.accuracy ?? undefined,
      speed: location.coords.speed ?? null,
      heading: location.coords.heading ?? null,
    }));

    // Lire les points existants et ajouter les nouveaux
    const existingData = await AsyncStorage.getItem(STORAGE_KEY);
    const existingPoints: BGPoint[] = existingData ? JSON.parse(existingData) : [];
const mergedPoints = [
  ...existingPoints.filter(p => 
    !newPoints.some(np => np.timestamp === p.timestamp)
  ),
  ...newPoints.map(p => ({
    latitude: parseFloat(p.latitude.toFixed(6)),
    longitude: parseFloat(p.longitude.toFixed(6)),
    timestamp: p.timestamp
  }))
];
    // Limiter le nombre de points stockés pour éviter une surcharge mémoire
    const maxPoints = 1000;
    const pointsToStore = mergedPoints.slice(-maxPoints);

    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(pointsToStore));
    
    console.log(`Background task: Saved ${newPoints.length} new points, total: ${pointsToStore.length}`);
  } catch (error) {
    console.error('Background task: Failed to process location:', error.message || error);
  }
});

// Utilitaires pour l'interface utilisateur
export async function readBackgroundRoute(): Promise<BGPoint[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (error) {
    console.error('Failed to read background route:', error);
    return [];
  }
}

export async function clearBackgroundRoute(): Promise<void> {
  try {
    await AsyncStorage.removeItem(STORAGE_KEY);
    console.log('Background route cleared');
  } catch (error) {
    console.error('Failed to clear background route:', error);
  }
}

export async function getBackgroundRouteStats(): Promise<{
  totalPoints: number;
  firstPoint?: BGPoint;
  lastPoint?: BGPoint;
  duration?: number;
}> {
  try {
    const points = await readBackgroundRoute();
    
    if (points.length === 0) {
      return { totalPoints: 0 };
    }

    const firstPoint = points[0];
    const lastPoint = points[points.length - 1];
    const duration = lastPoint.timestamp - firstPoint.timestamp;

    return {
      totalPoints: points.length,
      firstPoint,
      lastPoint,
      duration,
    };
  } catch (error) {
    console.error('Failed to get background route stats:', error);
    return { totalPoints: 0 };
  }
}