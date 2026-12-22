import type { ImageSourcePropType } from 'react-native';
import type { MascotMood } from '@reading-devo/shared';

export const FOSI_MOOD_ASSETS: Record<MascotMood, ImageSourcePropType> = {
  morning: require('../../../assets/mascot/fosi-morning.png'),
  afternoon: require('../../../assets/mascot/fosi-afternoon.png'),
  evening: require('../../../assets/mascot/fosi-evening.png'),
  late_night: require('../../../assets/mascot/fosi-late-night.png'),
  completed: require('../../../assets/mascot/fosi-completed.png'),
};
