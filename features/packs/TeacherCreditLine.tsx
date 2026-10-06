import type { StyleProp, TextStyle } from 'react-native';
import Text from '../shared/ThemedText';
import { useTeacherName } from './useTeacherName';

// "Your teacher: Mrs Martin" in the Credits box of Settings. Nothing for the original Ellie.
export default function TeacherCreditLine({ style }: { style?: StyleProp<TextStyle> }) {
  const name = useTeacherName();
  if (!name) return null;
  return <Text style={style}>- Your teacher: {name}</Text>;
}
