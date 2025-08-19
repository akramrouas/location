import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  StyleSheet,
  Dimensions,
  Text,
  TouchableOpacity,
  AppState,
  ScrollView,
  Alert,
} from 'react-native';
import MapView, { 
  Marker, 
  Polygon, 
  Polyline, 
  Circle, 
  PROVIDER_DEFAULT 
} from 'react-native-maps';
import * as Location from 'expo-location';
import * as turf from '@turf/turf';
import {
  LOCATION_TASK_NAME,
  readBackgroundRoute,
  clearBackgroundRoute,
  
} from './location-task';

const screenHeight = Dimensions.get('window').height;
const screenWidth = Dimensions.get('window').width;

type Coords = { latitude: number; longitude: number };

// Coordonnées de référence
const GOOGLE_HQ: Coords = { latitude: 37.4221, longitude: -122.0841 };
const APPLE_HQ: Coords = { latitude: 37.3355, longitude: -122.0105 };

// Zone de géofencing (polygon autour d'Apple Park)
const POLYGON_COORDINATES: Coords[] = [
  { latitude: 37.3355, longitude: -122.0105 },
  { latitude: 37.3362, longitude: -122.008 },
  { latitude: 37.334, longitude: -122.0075 },
  { latitude: 37.333, longitude: -122.0095 },
  { latitude: 37.3345, longitude: -122.011 },
];

export default function LocationTracker() {
  const [userCoords, setUserCoords] = useState<Coords | null>(null);
  const [routeCoords, setRouteCoords] = useState<Coords[]>([]);
  const [status, setStatus] = useState<'Inside' | 'Outside'>('Outside');
  const [bgPoints, setBgPoints] = useState<Coords[]>([]);
  const [isTracking, setIsTracking] = useState(false);
  const [locationPermission, setLocationPermission] = useState<string>('unknown');
  const [backgroundPermission, setBackgroundPermission] = useState<string>('unknown');
  
  const appState = useRef(AppState.currentState);
  const mapRef = useRef<MapView>(null);
  const locationSubscription = useRef<Location.LocationSubscription | null>(null);

  // Vérifier les permissions
  const checkPermissions = async () => {
    try {
      const foreground = await Location.getForegroundPermissionsAsync();
      setLocationPermission(foreground.status);
      
      const background = await Location.getBackgroundPermissionsAsync();
      setBackgroundPermission(background.status);
      
      return {
        foreground: foreground.status === 'granted',
        background: background.status === 'granted'
      };
    } catch (error) {
      console.error('Error checking permissions:', error);
      return { foreground: false, background: false };
    }
  };

  // Demander les permissions
  const requestPermissions = async () => {
    try {
      // Permission foreground d'abord
      const foregroundResult = await Location.requestForegroundPermissionsAsync();
      setLocationPermission(foregroundResult.status);
      
      if (foregroundResult.status !== 'granted') {
        Alert.alert(
          'Permission requise',
          'L\'accès à la localisation est nécessaire pour cette application.'
        );
        return false;
      }

      // Puis permission background
      const backgroundResult = await Location.requestBackgroundPermissionsAsync();
      setBackgroundPermission(backgroundResult.status);
      
      if (backgroundResult.status !== 'granted') {
        Alert.alert(
          'Permission arrière-plan',
          'Pour un suivi continu, autorisez la localisation en arrière-plan dans les paramètres.'
        );
      }

      return true;
    } catch (error) {
      console.error('Error requesting permissions:', error);
      Alert.alert('Erreur', 'Impossible de demander les permissions');
      return false;
    }
  };

  // Démarrer le suivi de position en temps réel
  const ensureLocationPermissions = async () => {
    try {
      // Vérifier d'abord les permissions existantes
      const { status: existingStatus } = await Location.getForegroundPermissionsAsync();
      
      if (existingStatus !== 'granted') {
        // Demander les permissions si pas encore accordées
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Permission refusée', 'L\'accès à la localisation est nécessaire pour cette application.');
          return false;
        }
      }
      return true;
    } catch (error) {
      console.error('Error checking location permissions:', error);
      return false;
    }
  };

  const startForegroundTracking = async () => {
    try {
      if (locationSubscription.current) {
        locationSubscription.current.remove();
      }

      const subscription = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.BestForNavigation,
          distanceInterval: 1,
          timeInterval: 1000,
        },
        (position) => {
          const coords = {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          };

          setUserCoords(coords);
          setRouteCoords(prev => [...prev, coords]);

            // Centrer la carte sur la nouvelle position sans forcer le zoom
            const currentRegion = mapRef.current?.__lastRegion;
            mapRef.current?.animateToRegion({
              latitude: coords.latitude,
              longitude: coords.longitude,
              latitudeDelta: currentRegion?.latitudeDelta ?? 0.015,
              longitudeDelta: currentRegion?.longitudeDelta ?? 0.0121,
            }, 500);

          // Vérifier géofencing
          checkGeofencing(coords);
        }
      );

      locationSubscription.current = subscription;
      console.log('Foreground tracking started');
    } catch (error) {
      console.error('Error starting foreground tracking:', error);
      Alert.alert('Erreur', 'Impossible de démarrer le suivi');
    }
  };

  // Vérifier si l'utilisateur est dans la zone géographique définie
  const checkGeofencing = (coords: Coords) => {
    try {
      const point = turf.point([coords.longitude, coords.latitude]);
      const polygon = turf.polygon([
        POLYGON_COORDINATES
          .map(c => [c.longitude, c.latitude])
          .concat([[POLYGON_COORDINATES[0].longitude, POLYGON_COORDINATES[0].latitude]])
      ]);
      
      const isInside = turf.booleanPointInPolygon(point, polygon);
      setStatus(isInside ? 'Inside' : 'Outside');
    } catch (error) {
      console.error('Error checking geofencing:', error);
    }
  };

  // Démarrer le tracking background
  const startBackgroundTracking = async () => {
    try {
      // Vérifier si déjà en cours
      const isTaskDefined = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME);
      if (isTaskDefined) {
        Alert.alert('Info', 'Le suivi en arrière-plan est déjà actif');
        setIsTracking(true);
        return;
      }

      // Demander les permissions foreground d'abord
      const foregroundResult = await Location.requestForegroundPermissionsAsync();
      if (foregroundResult.status !== 'granted') {
        Alert.alert('Permission refusée', 'La permission de localisation est requise pour le suivi en arrière-plan.');
        return;
      }

      // Demander les permissions background
      const backgroundResult = await Location.requestBackgroundPermissionsAsync();
      if (backgroundResult.status !== 'granted') {
        Alert.alert(
          'Permission arrière-plan requise',
          'Pour un suivi continu, veuillez autoriser la localisation "Toujours" dans les paramètres de votre appareil.\n\nVous pouvez continuer avec le suivi en premier plan uniquement.',
          [
            { text: 'Continuer sans arrière-plan', style: 'cancel' },
            { text: 'Ouvrir paramètres', onPress: () => {
              // Sur iOS/Android, l'utilisateur doit aller manuellement dans les paramètres
              Alert.alert('Instructions', 'Allez dans Paramètres > Confidentialité > Localisation > Cette App > Sélectionnez "Toujours"');
            }}
          ]
        );
        return;
      }

      console.log('Starting background location updates...');

      await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
        accuracy: Location.Accuracy.Balanced,
        timeInterval: 10000, // 10 secondes (plus conservateur)
        distanceInterval: 10, // 10 mètres
        deferredUpdatesInterval: 30000, // 30 secondes
        foregroundService: {
          notificationTitle: 'Suivi de localisation',
          notificationBody: 'Votre position est suivie en arrière-plan',
          notificationColor: '#2D6EDE',
        },
        showsBackgroundLocationIndicator: true,
        pausesUpdatesAutomatically: true, // Permet d'économiser la batterie
      });

      setIsTracking(true);
      Alert.alert('Succès', 'Suivi en arrière-plan démarré avec succès');
      console.log('Background tracking started successfully');
      
    } catch (error) {
      console.error('Error starting background tracking:', error);
      Alert.alert(
        'Erreur de démarrage', 
        `Impossible de démarrer le suivi en arrière-plan:\n${error.message || error}`
      );
    }
  };

  // Arrêter le tracking background
  const stopBackgroundTracking = async () => {
    try {
      const hasStarted = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME);
      
      if (hasStarted) {
        await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
        setIsTracking(false);
        Alert.alert('Arrêté', 'Suivi en arrière-plan arrêté');
      } else {
        Alert.alert('Info', 'Aucun suivi en arrière-plan actif');
      }
    } catch (error) {
      console.error('Error stopping background tracking:', error);
      Alert.alert('Erreur', 'Impossible d\'arrêter le suivi');
    }
  };

  // Charger les points enregistrés en arrière-plan
  const loadBackgroundPoints = async () => {
    try {
      const points = await readBackgroundRoute();
      setBgPoints(points);
      
      if (points.length > 0) {
        Alert.alert('Points chargés', `${points.length} points trouvés`);
      } else {
        Alert.alert('Aucun point', 'Aucun point enregistré en arrière-plan');
      }
    } catch (error) {
      console.error('Error loading background points:', error);
      Alert.alert('Erreur', 'Impossible de charger les points');
    }
  };

  // Effacer les points background
  const clearBackgroundPoints = async () => {
    try {
      await clearBackgroundRoute();
      setBgPoints([]);
      Alert.alert('Effacé', 'Points en arrière-plan effacés');
    } catch (error) {
      console.error('Error clearing background points:', error);
      Alert.alert('Erreur', 'Impossible d\'effacer les points');
    }
  };

  // Initialisation
  useEffect(() => {
    const initialize = async () => {
      try {
        await checkPermissions();
        
        // S'assurer que les permissions sont accordées avant d'obtenir la position
        const hasPermission = await ensureLocationPermissions();
        if (!hasPermission) {
          console.log('Location permission not granted, using default position');
          setUserCoords(GOOGLE_HQ);
          return;
        }

        // Obtenir la position actuelle
        const currentPosition = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.BestForNavigation,
        });
        
        const initialCoords = {
          latitude: currentPosition.coords.latitude,
          longitude: currentPosition.coords.longitude,
        };
        
        setUserCoords(initialCoords);
        setRouteCoords([initialCoords]);
        checkGeofencing(initialCoords);
        
        // Démarrer le suivi en temps réel
        await startForegroundTracking();
      } catch (error) {
        console.error('Error during initialization:', error);
        Alert.alert(
          'Erreur de localisation', 
          'Impossible d\'obtenir votre position. Utilisation de la position par défaut.'
        );
        // Position par défaut si la localisation échoue
        setUserCoords(GOOGLE_HQ);
      }

      // Vérifier si le tracking background est déjà actif
      
      try {
        const hasStarted = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME);
        setIsTracking(hasStarted);
      } catch (error) {
        console.error('Error checking background tracking status:', error);
      }
    };

    initialize();

    // Cleanup
    return () => {
      if (locationSubscription.current) {
        locationSubscription.current.remove();
      }
    };
  }, []);

  // Gérer le retour en premier plan
  useEffect(() => {
    const handleAppStateChange = async (nextAppState: any) => {
      if (appState.current.match(/inactive|background/) && nextAppState === 'active') {
        // App revient au premier plan - fusionner les points background
        try {
          const backgroundPoints = await readBackgroundRoute();
          
          if (backgroundPoints.length > 0) {
            const newCoords = backgroundPoints.map(p => ({
              latitude: p.latitude,
              longitude: p.longitude,
            }));
            
            setRouteCoords(prev => [...prev, ...newCoords]);
            await clearBackgroundRoute();
            
            console.log(`Merged ${backgroundPoints.length} background points`);
          }
        } catch (error) {
          console.error('Error merging background points:', error);
        }
      }
      
      appState.current = nextAppState;
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => subscription.remove();
  }, []);

  return (
    <View style={styles.container}>
      <MapView
        ref={mapRef}
        provider={PROVIDER_DEFAULT}
        style={styles.map}
        region={
          userCoords
            ? {
                latitude: userCoords.latitude,
                longitude: userCoords.longitude,
                latitudeDelta: 0.015,
                longitudeDelta: 0.0121,
              }
            : {
                latitude: GOOGLE_HQ.latitude,
                longitude: GOOGLE_HQ.longitude,
                latitudeDelta: 0.015,
                longitudeDelta: 0.0121,
              }
        }
        showsUserLocation
        showsCompass
        loadingEnabled
        zoomEnabled
        pitchEnabled
        rotateEnabled
      >


        {/* Marqueurs de référence */}
        <Marker coordinate={APPLE_HQ} title="Apple Park" pinColor="purple" />
        <Marker coordinate={GOOGLE_HQ} title="Google HQ" pinColor="red" />
        
        {/* Position utilisateur */}
        {userCoords && (
          <Marker
            coordinate={userCoords}
            title="Ma position"
            pinColor="orange"
          />
        )}
        
        {/* Tracé du parcours en temps réel */}
        {routeCoords.length > 1 && (
          <Polyline
            coordinates={routeCoords}
            strokeColor="#2D6EDE"
            strokeWidth={4}
          />
        )}
        
        {/* Points enregistrés en arrière-plan */}
        {bgPoints.length > 1 && (
          <Polyline
            coordinates={bgPoints}
            strokeColor="#FF6B6B"
            strokeWidth={3}
            lineDashPattern={[5, 5]}
          />
        )}
        
        {/* Zone de géofencing */}
        <Polygon
          coordinates={POLYGON_COORDINATES}
          strokeColor="rgba(0,0,255,0.8)"
          fillColor="rgba(0,0,255,0.3)"
          strokeWidth={2}
        />
        
        {/* Cercle autour de Google HQ */}
        <Circle
          center={GOOGLE_HQ}
          radius={300}
          strokeColor="rgba(255,0,0,0.7)"
          fillColor="rgba(255,0,0,0.2)"
          strokeWidth={2}
        />
            

        
      </MapView>


      {/* Informations de position */}
      <View style={styles.infoContainer}>
        <Text style={styles.infoText}>
          Lat: {userCoords?.latitude?.toFixed(5) ?? 'N/A'}
        </Text>
        <Text style={styles.infoText}>
          Lng: {userCoords?.longitude?.toFixed(5) ?? 'N/A'}
        </Text>
        <Text style={[styles.infoText, { color: status === 'Inside' ? 'green' : 'red' }]}>
          Zone: {status}
        </Text>
        <Text style={styles.infoText}>Points: {routeCoords.length}</Text>
      </View>

      {/* Statut des permissions */}
      <View style={styles.permissionsContainer}>
        <Text style={styles.permissionText}>
          📍 Localisation: {locationPermission}
        </Text>
        <Text style={styles.permissionText}>
          🔄 Arrière-plan: {backgroundPermission}
        </Text>
      </View>

      {/* Contrôles */}
      <View style={styles.controlsContainer}>
        <ScrollView style={styles.controlsScrollView} showsVerticalScrollIndicator={false}>
          <TouchableOpacity
            style={[styles.button, isTracking ? styles.buttonStop : styles.buttonStart]}
            onPress={isTracking ? stopBackgroundTracking : startBackgroundTracking}
          >
            <Text style={styles.buttonText}>
              {isTracking ? 'Arrêter suivi BG' : 'Démarrer suivi BG'}
            </Text>
          </TouchableOpacity>
          
          <TouchableOpacity
            style={styles.button}
            onPress={loadBackgroundPoints}
          >
            <Text style={styles.buttonText}>Charger points BG ({bgPoints.length})</Text>
          </TouchableOpacity>
          
          <TouchableOpacity
            style={styles.button}
            onPress={clearBackgroundPoints}
          >
            <Text style={styles.buttonText}>Effacer points BG</Text>
          </TouchableOpacity>
          
          <TouchableOpacity
            style={styles.button}
            onPress={requestPermissions}
          >
            <Text style={styles.buttonText}>Demander permissions</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  map: {
    width: screenWidth,
    height: screenHeight,
  },
  infoContainer: {
    position: 'absolute',
    top: 60,
    left: 20,
    backgroundColor: 'white',
    padding: 12,
    borderRadius: 8,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  infoText: {
    fontSize: 14,
    fontWeight: '500',
    marginVertical: 1,
  },
  permissionsContainer: {
    position: 'absolute',
    top: 60,
    right: 20,
    backgroundColor: 'white',
    padding: 8,
    borderRadius: 6,
    elevation: 2,
  },
  permissionText: {
    fontSize: 12,
    marginVertical: 1,
  },
  controlsContainer: {
    position: 'absolute',
    bottom: 40,
    left: 20,
    right: 20,
    maxHeight: 200,
  },
  controlsScrollView: {
    backgroundColor: 'white',
    borderRadius: 10,
    padding: 10,
    elevation: 5,
  },
  button: {
    backgroundColor: '#2D6EDE',
    padding: 12,
    borderRadius: 8,
    marginVertical: 4,
    alignItems: 'center',
  },
  buttonStart: {
    backgroundColor: '#4CAF50',
  },
  buttonStop: {
    backgroundColor: '#F44336',
  },
  buttonText: {
    color: 'white',
    fontSize: 14,
    fontWeight: '600',
  },
});