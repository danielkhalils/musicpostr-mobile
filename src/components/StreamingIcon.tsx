import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

interface StreamingIconProps {
  name: string;
  size?: number;
}

export function StreamingIcon({ name, size = 24 }: StreamingIconProps) {
  const norm = name.toLowerCase().trim();

  switch (norm) {
    case 'spotify':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Rect width="24" height="24" rx="12" fill="#1DB954" />
          <Path
            d="M17.433 16.745a.75.75 0 0 1-1.033.248c-2.827-1.728-6.386-2.119-10.578-1.162a.75.75 0 1 1-.334-1.462c4.593-1.05 8.528-.604 11.697 1.343.344.21.455.66.248 1.033zm1.39-3.084a.938.938 0 0 1-1.29.31c-3.235-1.99-8.167-2.565-11.994-1.403a.938.938 0 1 1-.548-1.792c4.372-1.328 9.805-.684 13.522 1.596a.938.938 0 0 1 .31 1.289zm.12-3.22c-3.878-2.303-10.28-2.516-13.99-1.39a1.125 1.125 0 0 1-.655-2.152c4.258-1.293 11.31-1.043 15.78 1.611a1.125 1.125 0 1 1-1.135 1.932z"
            fill="#ffffff"
          />
        </Svg>
      );

    case 'apple music':
    case 'apple':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Rect width="24" height="24" rx="12" fill="#FA2D48" />
          <Path
            d="M16.5 6.45c0-.1-.08-.18-.18-.18h-6.64c-.1 0-.18.08-.18.18v8.66a2.63 2.63 0 1 1-1.5-2.38V5.37c0-.15.12-.27.27-.27h7.96c.15 0 .27.12.27.27v7.54a2.63 2.63 0 1 1-1.5-2.38V6.45z"
            fill="#ffffff"
          />
        </Svg>
      );

    case 'youtube music':
    case 'youtube':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Rect width="24" height="24" rx="12" fill="#FF0000" />
          <Circle cx="12" cy="12" r="7.2" stroke="#ffffff" strokeWidth="1.4" />
          <Path d="M10.1 8.8L15.6 12L10.1 15.2V8.8Z" fill="#ffffff" />
        </Svg>
      );

    case 'deezer':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Rect width="24" height="24" rx="12" fill="#A238FF" />
          {/* Oficial coração roxo/branco Deezer */}
          <Path
            d="M12 18.2c-.32 0-.64-.11-.9-.33-2.66-2.22-5.3-4.38-5.3-7.31 0-2.06 1.56-3.66 3.55-3.66 1.13 0 2.09.54 2.65 1.38.56-.84 1.52-1.38 2.65-1.38 1.99 0 3.55 1.6 3.55 3.66 0 2.93-2.64 5.09-5.3 7.31-.26.22-.58.33-.9.33z"
            fill="#ffffff"
          />
        </Svg>
      );

    case 'amazon music':
    case 'amazon':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Rect width="24" height="24" rx="12" fill="#00A8E1" />
          {/* Sorriso icônico Amazon + seta */}
          <Path
            d="M6.4 13.6c3.2 2.2 7.5 2.4 10.7.5"
            stroke="#ffffff"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <Path
            d="M15.4 12.9l2.4.7-.6 2.3"
            stroke="#ffffff"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Barras de áudio estilizadas */}
          <Path
            d="M8.5 8.5v2.6M11 7.2v3.9M13.5 8.1v3M16 9v2.1"
            stroke="#ffffff"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        </Svg>
      );

    case 'tidal':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Rect width="24" height="24" rx="12" fill="#0B0B0D" />
          <Path
            d="M7.6 10.2L5.6 8.2 3.6 10.2 5.6 12.2 7.6 10.2zm4.4 0L10 8.2 8 10.2 10 12.2 12 10.2zm4.4 0L14.4 8.2 12.4 10.2 14.4 12.2 16.4 10.2zm-4.4 4.4L10 12.6 8 14.6 10 16.6 12 14.6zm8.4-4.4L18.4 8.2 16.4 10.2 18.4 12.2 20.4 10.2z"
            fill="#ffffff"
          />
        </Svg>
      );

    case 'soundcloud':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Rect width="24" height="24" rx="12" fill="#FF5500" />
          <Path
            d="M16.9 10.6c-.28 0-.55.05-.8.15-.3-1.85-1.9-3.25-3.83-3.25-.47 0-.93.09-1.34.25-.16.06-.2.13-.2.26v6.99c0 .15.12.27.27.27h5.9c1.24 0 2.25-1.01 2.25-2.25 0-1.34-1.01-2.42-2.25-2.42z"
            fill="#ffffff"
          />
          <Path
            d="M9.5 9.2v6M7.7 10.3v4.9M5.9 11.7v3.3"
            stroke="#ffffff"
            strokeWidth="1.25"
            strokeLinecap="round"
          />
        </Svg>
      );

    default:
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Rect width="24" height="24" rx="12" fill="#7C3AED" />
          <Path
            d="M12 6v12M6 12h12"
            stroke="#ffffff"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </Svg>
      );
  }
}
