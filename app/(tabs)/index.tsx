import { View, StyleSheet } from 'react-native';
import LocationTracker from './tracker';

export default function HomeTab() {
  return (
    <View style={styles.container}>
      <LocationTracker/>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});