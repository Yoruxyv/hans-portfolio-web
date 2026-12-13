import grove from '@/shared/wind/grove.mp3?url&no-inline';
import bird from '@/shared/wind/bird.mp3?url&no-inline';
import rain from '@/shared/wind/rain.mp3?url&no-inline';
import bugs from '@/shared/wind/bugs.mp3?url&no-inline';
import summer from '@/shared/wind/summer.mp3?url&no-inline';
import festival from '@/shared/wind/festival.mp3?url&no-inline';
import dry from '@/shared/wind/dry.mp3?url&no-inline';
export const tracks = {
  grove: {
    url: grove,
    integrity: 'sha256-lfCeUwvDUGPsTs1LjIXZd++/RkQy732GWdM8X9SP/AI=',
    hp: 120,
    lp: 7400,
    rms: 0.0006856187372677826,
  },
  bird: {
    url: bird,
    integrity: 'sha256-XqcbDFxxWUyRL5ZWeRkjXiovK2hWvpsHNSFqW08Cjbg=',
    hp: 1100,
    lp: 6200,
    rms: 0.04242974068663559,
  },
  rain: {
    url: rain,
    integrity: 'sha256-ThcfKdmMdGe+1Us7j+UMHtzIuM8Tk9aR1i4l+jRgEgY=',
    hp: 235,
    lp: 8550,
    rms: 0.001674013549387371,
  },
  bugs: {
    url: bugs,
    integrity: 'sha256-aZJN5DRa8CNjz7N3M5nRGNFanBJ7xLkK+R1lWo5j02w=',
    hp: 1200,
    lp: 6900,
    rms: 0.0851920319808851,
  },
  summer: {
    url: summer,
    integrity: 'sha256-EWTAtIoreeGISUuGGLTpPft3UzvHk5NatctQH/mfj80=',
    hp: 850,
    lp: 7100,
    rms: 0.002585818396164134,
  },
  festival: {
    url: festival,
    integrity: 'sha256-ZskzSO+iJmE2zri1HgnWdFD+33EEPx8W1aBXLt+md3g=',
    hp: 75,
    lp: 2700,
    rms: 0.0026692030153153473,
  },
  dry: {
    url: dry,
    integrity: 'sha256-Wi7a4eWAkZcJYMATYRRQUdC4EY5kqcaAF8RduIGXuBA=',
    hp: 610,
    lp: 8500,
    rms: 0.0029814017383704957,
  },
} as const;
