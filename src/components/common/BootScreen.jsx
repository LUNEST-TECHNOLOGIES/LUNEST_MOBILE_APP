import { ActivityIndicator, Image, StyleSheet, View } from 'react-native';

export default function BootScreen() {
  return (
    <View style={styles.screen} accessibilityLabel="LUNEST loading">
      <View style={styles.logoCard}>
        <Image
          source={require('../../../assets/images/lunest-logo-white.png')}
          style={styles.logo}
          resizeMode="contain"
          accessibilityLabel="LUNEST"
        />
      </View>
      <ActivityIndicator size="large" color="#FFFFFF" accessibilityLabel="Loading LUNEST" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    minHeight: '100%',
    backgroundColor: '#010135',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 32,
  },
  logoCard: {
    maxWidth: '100%',
    paddingVertical: 12,
  },
  logo: {
    width: 220,
    height: 48,
    maxWidth: '100%',
  },
});
