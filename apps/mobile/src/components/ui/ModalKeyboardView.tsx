import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

interface ModalKeyboardViewProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  keyboardVerticalOffset?: number;
}

/**
 * Contenedor seguro para modales con campos de texto en iOS y Android.
 * En iOS utiliza KeyboardAvoidingView con `behavior="padding"`.
 * En Android mide la posición inferior real del contenedor frente al borde superior
 * del teclado (`endCoordinates.screenY`) y solo aplica `paddingBottom` por el
 * solapamiento real, evitando el doble desplazamiento cuando Android ya redimensionó
 * la ventana (`softwareKeyboardLayoutMode: "resize"`).
 */
export function ModalKeyboardView({
  children,
  style,
  keyboardVerticalOffset = 0,
}: ModalKeyboardViewProps) {
  const containerRef = useRef<ComponentRef<typeof View>>(null);
  const [androidOverlap, setAndroidOverlap] = useState(0);

  useEffect(() => {
    if (Platform.OS !== 'android') return;

    let rafId: number | null = null;
    let timerId: ReturnType<typeof setTimeout> | null = null;

    const clearPending = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
    };

    const measureOverlap = (keyboardTopY: number) => {
      containerRef.current?.measureInWindow((_x, y, _width, height) => {
        if (height <= 0 || keyboardTopY <= 0) return;
        const containerBottomY = y + height;
        const overlap = Math.max(0, Math.round(containerBottomY - keyboardTopY));
        setAndroidOverlap(overlap);
      });
    };

    const showSub = Keyboard.addListener('keyboardDidShow', (event) => {
      clearPending();
      const keyboardTopY = event.endCoordinates?.screenY ?? 0;
      // Esperar un frame para que Android termine de aplicar adjustResize si corresponde
      rafId = requestAnimationFrame(() => {
        measureOverlap(keyboardTopY);
        // Re-medir brevemente por si el resize de ventana llega ligeramente después del evento
        timerId = setTimeout(() => {
          measureOverlap(keyboardTopY);
        }, 80);
      });
    });

    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      clearPending();
      setAndroidOverlap(0);
    });

    return () => {
      clearPending();
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  if (Platform.OS === 'ios') {
    return (
      <KeyboardAvoidingView
        style={style}
        behavior="padding"
        keyboardVerticalOffset={keyboardVerticalOffset}
      >
        {children}
      </KeyboardAvoidingView>
    );
  }

  return (
    <View
      ref={containerRef}
      collapsable={false}
      style={[
        style,
        androidOverlap > 0 ? { paddingBottom: androidOverlap } : null,
      ]}
    >
      {children}
    </View>
  );
}
