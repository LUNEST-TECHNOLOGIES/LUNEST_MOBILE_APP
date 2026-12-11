import React, { useCallback, useEffect, useRef } from "react";
import { Platform, useWindowDimensions, View } from "react-native";
import { useProductTour } from "../../context/ProductTourContext";

/**
 * TourAnchor Component
 * Wraps UI elements that need to be spotlighted by the product tour.
 * Measures element bounds in screen coordinates and registers with ProductTourContext.
 */
export const TourAnchor = ({ id, children, style, padding = 6 }) => {
  const { registerAnchor, unregisterAnchor, tourState, currentStep } = useProductTour();
  const isActiveTarget = currentStep?.anchorId === id;
  const elementRef = useRef(null);
  const { width, height } = useWindowDimensions();

  const measureAndRegister = useCallback(() => {
    if (!elementRef.current || !id) return;

    if (Platform.OS === "web") {
      try {
        const node = elementRef.current;
        if (node && typeof node.getBoundingClientRect === "function") {
          const rect = node.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            registerAnchor(id, {
              x: rect.left,
              y: rect.top,
              width: rect.width,
              height: rect.height,
              padding,
            });
            return;
          }
        }
      } catch (_error) {
        // Fallback to measureInWindow
      }
    }

    if (
      elementRef.current &&
      typeof elementRef.current.measureInWindow === "function"
    ) {
      elementRef.current.measureInWindow((x, y, w, h) => {
        if (w > 0 && h > 0) {
          registerAnchor(id, {
            x,
            y,
            width: w,
            height: h,
            padding,
          });
        }
      });
    }
  }, [elementRef, id, padding, registerAnchor]);

  useEffect(() => {
    // Measure on mount or when window size changes
    const timer = setTimeout(measureAndRegister, 150);
    return () => clearTimeout(timer);
  }, [width, height, tourState, isActiveTarget, id, measureAndRegister]);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return undefined;
    const scheduleMeasure = () => requestAnimationFrame(measureAndRegister);
    window.addEventListener("scroll", scheduleMeasure, true);
    window.addEventListener("resize", scheduleMeasure);
    return () => {
      window.removeEventListener("scroll", scheduleMeasure, true);
      window.removeEventListener("resize", scheduleMeasure);
    };
  }, [id, width, height, measureAndRegister]);

  useEffect(() => {
    return () => {
      if (id) unregisterAnchor(id);
    };
  }, [id, unregisterAnchor]);

  return (
    <View
      ref={elementRef}
      onLayout={() => {
        setTimeout(measureAndRegister, 50);
      }}
      collapsable={false}
      style={style}
    >
      {children}
    </View>
  );
};

export default TourAnchor;
