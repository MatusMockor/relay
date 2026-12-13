import { type SFSymbol, SymbolView, type SymbolWeight } from 'expo-symbols';
import { View } from 'react-native';

export interface SfSymbolProps {
  readonly name: SFSymbol;
  readonly color: string;
  readonly size: number;
  readonly weight?: SymbolWeight;
}

export function SfSymbol({ name, color, size, weight = 'regular' }: SfSymbolProps) {
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size }}
    >
      <SymbolView
        name={name}
        tintColor={color}
        size={size}
        weight={weight}
        resizeMode="scaleAspectFit"
        fallback={null}
      />
    </View>
  );
}
