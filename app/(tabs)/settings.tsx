import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Switch,
} from 'react-native';
import * as Location from 'expo-location';
import { getBackgroundRouteStats, clearBackgroundRoute } from "./location-task";

export default function SettingsTab() {
  const [locationPermission, setLocationPermission] = useState<string>('unknown');
  const [backgroundPermission, setBackgroundPermission] = useState<string>('unknown');
  const [routeStats, setRouteStats] = useState<any>({});
  const [highAccuracy, setHighAccuracy] = useState(true);

  const checkPermissions = async () => {
    const foreground = await Location.getForegroundPermissionsAsync();
    setLocationPermission(foreground.status);
    
    const background = await Location.getBackgroundPermissionsAsync();
    setBackgroundPermission(background.status);
  };

  const loadRouteStats = async () => {
    const stats = await getBackgroundRouteStats();
    setRouteStats(stats);
  };

  const requestLocationPermission = async () => {
    const result = await Location.requestForegroundPermissionsAsync();
    setLocationPermission(result.status);
    
    if (result.status === 'granted') {
      Alert.alert('Succès', 'Permission de localisation accordée');
    }
  };

  const requestBackgroundPermission = async () => {
    const result = await Location.requestBackgroundPermissionsAsync();
    setBackgroundPermission(result.status);
    
    if (result.status === 'granted') {
      Alert.alert('Succès', 'Permission arrière-plan accordée');
    } else {
      Alert.alert(
        'Permission requise',
        'Pour un suivi continu, veuillez autoriser la localisation "Toujours" dans les paramètres de l\'appareil.'
      );
    }
  };

  const clearAllData = async () => {
    Alert.alert(
      'Confirmer',
      'Êtes-vous sûr de vouloir effacer toutes les données ?',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Effacer',
          style: 'destructive',
          onPress: async () => {
            await clearBackgroundRoute();
            await loadRouteStats();
            Alert.alert('Terminé', 'Toutes les données ont été effacées');
          },
        },
      ]
    );
  };

  useEffect(() => {
    checkPermissions();
    loadRouteStats();
  }, []);

  const formatDuration = (ms: number) => {
    const hours = Math.floor(ms / (1000 * 60 * 60));
    const minutes = Math.floor((ms % (1000 * 60 * 60)) / (1000 * 60));
    return `${hours}h ${minutes}m`;
  };

  const formatDate = (timestamp: number) => {
    return new Date(timestamp).toLocaleString('fr-FR');
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Permissions</Text>
        
        <View style={styles.permissionItem}>
          <View style={styles.permissionInfo}>
            <Text style={styles.permissionLabel}>Localisation</Text>
            <Text style={[
              styles.permissionStatus,
              { color: locationPermission === 'granted' ? '#4CAF50' : '#F44336' }
            ]}>
              {locationPermission}
            </Text>
          </View>
          {locationPermission !== 'granted' && (
            <TouchableOpacity
              style={styles.permissionButton}
              onPress={requestLocationPermission}
            >
              <Text style={styles.buttonText}>Demander</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.permissionItem}>
          <View style={styles.permissionInfo}>
            <Text style={styles.permissionLabel}>Arrière-plan</Text>
            <Text style={[
              styles.permissionStatus,
              { color: backgroundPermission === 'granted' ? '#4CAF50' : '#F44336' }
            ]}>
              {backgroundPermission}
            </Text>
          </View>
          {backgroundPermission !== 'granted' && (
            <TouchableOpacity
              style={styles.permissionButton}
              onPress={requestBackgroundPermission}
            >
              <Text style={styles.buttonText}>Demander</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Statistiques du parcours</Text>
        
        <View style={styles.statItem}>
          <Text style={styles.statLabel}>Points enregistrés :</Text>
          <Text style={styles.statValue}>{routeStats.totalPoints || 0}</Text>
        </View>

        {routeStats.firstPoint && (
          <>
            <View style={styles.statItem}>
              <Text style={styles.statLabel}>Premier point :</Text>
              <Text style={styles.statValue}>
                {formatDate(routeStats.firstPoint.timestamp)}
              </Text>
            </View>

            <View style={styles.statItem}>
              <Text style={styles.statLabel}>Dernier point :</Text>
              <Text style={styles.statValue}>
                {formatDate(routeStats.lastPoint.timestamp)}
              </Text>
            </View>

            <View style={styles.statItem}>
              <Text style={styles.statLabel}>Durée totale :</Text>
              <Text style={styles.statValue}>
                {formatDuration(routeStats.duration)}
              </Text>
            </View>
          </>
        )}

        <TouchableOpacity style={styles.refreshButton} onPress={loadRouteStats}>
          <Text style={styles.buttonText}>Actualiser</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Paramètres</Text>
        
        <View style={styles.settingItem}>
          <Text style={styles.settingLabel}>Haute précision GPS</Text>
          <Switch
            value={highAccuracy}
            onValueChange={setHighAccuracy}
            trackColor={{ false: '#767577', true: '#81b0ff' }}
            thumbColor={highAccuracy ? '#2D6EDE' : '#f4f3f4'}
          />
        </View>

        <View style={styles.settingInfo}>
          <Text style={styles.infoText}>
            La haute précision GPS améliore la localisation mais consomme plus de batterie.
          </Text>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Actions</Text>
        
        <TouchableOpacity style={styles.dangerButton} onPress={clearAllData}>
          <Text style={styles.buttonText}>Effacer toutes les données</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.footer}>
        <Text style={styles.footerText}>
          Version 1.0.0{'\n'}
          Géolocalisation en temps réel avec suivi arrière-plan
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
  },
  section: {
    backgroundColor: 'white',
    marginHorizontal: 16,
    marginVertical: 8,
    padding: 16,
    borderRadius: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 16,
    color: '#333',
  },
  permissionItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5E5',
  },
  permissionInfo: {
    flex: 1,
  },
  permissionLabel: {
    fontSize: 16,
    fontWeight: '500',
    color: '#333',
  },
  permissionStatus: {
    fontSize: 14,
    marginTop: 4,
    textTransform: 'capitalize',
  },
  permissionButton: {
    backgroundColor: '#2D6EDE',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
  },
  statItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  statLabel: {
    fontSize: 14,
    color: '#666',
  },
  statValue: {
    fontSize: 14,
    fontWeight: '500',
    color: '#333',
  },
  refreshButton: {
    backgroundColor: '#4CAF50',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 16,
  },
  settingItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
  },
  settingLabel: {
    fontSize: 16,
    fontWeight: '500',
    color: '#333',
  },
  settingInfo: {
    marginTop: 8,
    padding: 12,
    backgroundColor: '#F8F9FA',
    borderRadius: 6,
  },
  infoText: {
    fontSize: 14,
    color: '#666',
    lineHeight: 20,
  },
  dangerButton: {
    backgroundColor: '#F44336',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  buttonText: {
    color: 'white',
    fontSize: 14,
    fontWeight: '600',
  },
  footer: {
    alignItems: 'center',
    padding: 24,
  },
  footerText: {
    fontSize: 12,
    color: '#999',
    textAlign: 'center',
    lineHeight: 18,
  },
});