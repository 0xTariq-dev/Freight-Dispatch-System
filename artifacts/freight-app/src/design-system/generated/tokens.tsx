/* GENERATED FROM tokens.json -- DO NOT EDIT. Run scripts/build-tokens.mjs. */
// Portable design tokens (colors as hex). Web consumes the theme via
// src/index.css; mobile (Expo) and any other platform import this object so the
// whole product shares one source of truth.
export const tokens = {
  "color": {
    "light": {
      "background": "#FEFEFF",
      "foreground": "#26333A",
      "border": "#D4DFED",
      "card": "#FFFFFF",
      "cardForeground": "#26333A",
      "popover": "#FFFFFF",
      "popoverForeground": "#26333A",
      "primary": "#315F9A",
      "primaryForeground": "#FFFFFF",
      "secondary": "#E5EDF8",
      "secondaryForeground": "#344B6D",
      "muted": "#F3F6FA",
      "mutedForeground": "#53636A",
      "accent": "#F4E6C7",
      "accentForeground": "#5B4619",
      "destructive": "#B33E39",
      "destructiveForeground": "#FFFFFF",
      "input": "#798EA6",
      "ring": "#4A75B5",
      "chart1": "#397BC1",
      "chart2": "#3B8E80",
      "chart3": "#B77A32",
      "chart4": "#765CA9",
      "chart5": "#BE5A6C",
      "chart6": "#277F9A",
      "chart7": "#C35C3D",
      "chart8": "#5E7F36",
      "sidebar": "#F9FBFD",
      "sidebarForeground": "#2C4045",
      "sidebarBorder": "#DCE5F1",
      "sidebarPrimary": "#315F9A",
      "sidebarPrimaryForeground": "#FFFFFF",
      "sidebarAccent": "#E5EDF8",
      "sidebarAccentForeground": "#344B6D",
      "sidebarRing": "#4A75B5",
      "success": "#1F7458",
      "successForeground": "#FFFFFF",
      "info": "#246A94",
      "infoForeground": "#FFFFFF",
      "warning": "#95570D",
      "warningForeground": "#FFFFFF",
      "invert": "#34434A",
      "invertForeground": "#FFFFFF",
      "spacePersonal": "#DCEEEB",
      "spacePersonalForeground": "#235752",
      "spaceTeam": "#E1EAF6",
      "spaceTeamForeground": "#35547D",
      "spaceFamily": "#F5E8C9",
      "spaceFamilyForeground": "#5E481B"
    },
    "dark": {
      "background": "#0C141D",
      "foreground": "#E8F2F0",
      "border": "#41546A",
      "card": "#162332",
      "cardForeground": "#E8F2F0",
      "popover": "#1B2839",
      "popoverForeground": "#E8F2F0",
      "primary": "#9CC4F3",
      "primaryForeground": "#17324F",
      "secondary": "#2A405B",
      "secondaryForeground": "#E7F0FA",
      "muted": "#213041",
      "mutedForeground": "#B2C4C1",
      "accent": "#54431F",
      "accentForeground": "#F1DCA7",
      "destructive": "#E47E75",
      "destructiveForeground": "#361312",
      "input": "#71869F",
      "ring": "#9CC4F3",
      "chart1": "#8DC1FF",
      "chart2": "#77D3C0",
      "chart3": "#F0BD70",
      "chart4": "#BDA1F4",
      "chart5": "#F295A8",
      "chart6": "#77CEDA",
      "chart7": "#F19373",
      "chart8": "#B6D37C",
      "sidebar": "#0B1119",
      "sidebarForeground": "#E8F2F0",
      "sidebarBorder": "#2E4055",
      "sidebarPrimary": "#9CC4F3",
      "sidebarPrimaryForeground": "#17324F",
      "sidebarAccent": "#22384F",
      "sidebarAccentForeground": "#E7F0FA",
      "sidebarRing": "#9CC4F3",
      "success": "#69C89E",
      "successForeground": "#102D22",
      "info": "#77B9E5",
      "infoForeground": "#102A3B",
      "warning": "#F0BE67",
      "warningForeground": "#3A270F",
      "invert": "#E8EFEE",
      "invertForeground": "#19282C",
      "spacePersonal": "#234A45",
      "spacePersonalForeground": "#D7F2EC",
      "spaceTeam": "#293D58",
      "spaceTeamForeground": "#E0EAF8",
      "spaceFamily": "#493D27",
      "spaceFamilyForeground": "#F5E5B5"
    }
  },
  "themePresets": {
    "openSpectrum": {
      "label": "Open Spectrum",
      "description": "Quiet teal accents with two coordinated light and dark surface treatments.",
      "light": {
        "primary": "#216E68",
        "primaryForeground": "#FFFFFF",
        "secondary": "#E4EFEC",
        "secondaryForeground": "#1E4944",
        "accent": "#F7E7BE",
        "accentForeground": "#5A4317",
        "ring": "#216E68",
        "chart1": "#278E83",
        "chart2": "#4B7F91",
        "chart3": "#B58A3B",
        "chart4": "#6473A8",
        "chart5": "#A85E68",
        "chart6": "#8B4A83",
        "chart7": "#BE5C38",
        "chart8": "#5B7530",
        "sidebarPrimary": "#216E68",
        "sidebarPrimaryForeground": "#FFFFFF",
        "sidebarAccent": "#E5F0ED",
        "sidebarAccentForeground": "#294A47",
        "sidebarRing": "#216E68"
      },
      "dark": {
        "primary": "#79C7BB",
        "primaryForeground": "#102A27",
        "secondary": "#2A4143",
        "secondaryForeground": "#E6F1EF",
        "accent": "#4E4026",
        "accentForeground": "#F4E4BD",
        "ring": "#79C7BB",
        "chart1": "#79C7BB",
        "chart2": "#83B8C9",
        "chart3": "#D8B56A",
        "chart4": "#A4AFE0",
        "chart5": "#D9919A",
        "chart6": "#D2A0CF",
        "chart7": "#F08B68",
        "chart8": "#B2C77C",
        "sidebarPrimary": "#79C7BB",
        "sidebarPrimaryForeground": "#102A27",
        "sidebarAccent": "#1F3033",
        "sidebarAccentForeground": "#E8F2F0",
        "sidebarRing": "#79C7BB"
      },
      "surfaceOptions": {
        "light": {
          "soft": {
            "background": "#FCFDFD",
            "border": "#D3E2DC",
            "card": "#FFFFFF",
            "popover": "#FFFFFF",
            "muted": "#F1F6F4",
            "input": "#789088",
            "sidebar": "#F9FCFA",
            "sidebarBorder": "#DCE8E4"
          },
          "tinted": {
            "background": "#E7F1EE",
            "border": "#C6DAD4",
            "card": "#F7F7F7",
            "popover": "#F7F7F7",
            "muted": "#DCEAE5",
            "input": "#6B887E",
            "sidebar": "#E3F0EB",
            "sidebarBorder": "#C8DBD5"
          }
        },
        "dark": {
          "soft": {
            "background": "#0A1110",
            "border": "#3D514C",
            "card": "#131F1C",
            "popover": "#172421",
            "muted": "#202D2A",
            "input": "#687D76",
            "sidebar": "#080E0D",
            "sidebarBorder": "#293A35"
          },
          "tinted": {
            "background": "#050B0A",
            "border": "#3A5C52",
            "card": "#0D1D1A",
            "popover": "#122821",
            "muted": "#162F28",
            "input": "#648A7D",
            "sidebar": "#030706",
            "sidebarBorder": "#25473D"
          }
        }
      }
    },
    "quietLilac": {
      "label": "Quiet Lilac",
      "description": "Muted violet accents with two coordinated light and dark surface treatments.",
      "light": {
        "primary": "#5D4B86",
        "primaryForeground": "#FFFFFF",
        "secondary": "#EBE7F4",
        "secondaryForeground": "#44375F",
        "accent": "#F5E7C2",
        "accentForeground": "#54431D",
        "ring": "#6B57A0",
        "chart1": "#6B57A0",
        "chart2": "#58779D",
        "chart3": "#A96A7C",
        "chart4": "#648D86",
        "chart5": "#B27B4B",
        "chart6": "#9A5C92",
        "chart7": "#C35D51",
        "chart8": "#667A35",
        "sidebarPrimary": "#5D4B86",
        "sidebarPrimaryForeground": "#FFFFFF",
        "sidebarAccent": "#EBE7F4",
        "sidebarAccentForeground": "#44375F",
        "sidebarRing": "#6B57A0"
      },
      "dark": {
        "primary": "#B8A6EB",
        "primaryForeground": "#211A32",
        "secondary": "#3B3152",
        "secondaryForeground": "#F0EBFC",
        "accent": "#5B4725",
        "accentForeground": "#F6E7C1",
        "ring": "#B8A6EB",
        "chart1": "#B8A6EB",
        "chart2": "#8FAED5",
        "chart3": "#D99AAC",
        "chart4": "#8FC4B7",
        "chart5": "#D9AD79",
        "chart6": "#D391CB",
        "chart7": "#ED8C75",
        "chart8": "#ADB96A",
        "sidebarPrimary": "#B8A6EB",
        "sidebarPrimaryForeground": "#211A32",
        "sidebarAccent": "#292334",
        "sidebarAccentForeground": "#EEE8FA",
        "sidebarRing": "#B8A6EB"
      },
      "surfaceOptions": {
        "light": {
          "soft": {
            "background": "#FFFFFF",
            "border": "#DFD9E9",
            "card": "#FFFFFF",
            "popover": "#FFFFFF",
            "muted": "#F4F2F8",
            "input": "#9384A5",
            "sidebar": "#FAF8FC",
            "sidebarBorder": "#E1DBED"
          },
          "tinted": {
            "background": "#EEEAF7",
            "border": "#D2C8E3",
            "card": "#F7F7F7",
            "popover": "#F7F7F7",
            "muted": "#E4DEF0",
            "input": "#8577A1",
            "sidebar": "#E9E4F3",
            "sidebarBorder": "#D5CCE7"
          }
        },
        "dark": {
          "soft": {
            "background": "#111017",
            "border": "#484454",
            "card": "#1E1D28",
            "popover": "#23222E",
            "muted": "#292732",
            "input": "#777183",
            "sidebar": "#0E0D14",
            "sidebarBorder": "#34313E"
          },
          "tinted": {
            "background": "#0F0B14",
            "border": "#59486B",
            "card": "#1C1627",
            "popover": "#251D36",
            "muted": "#2A2136",
            "input": "#8C78A6",
            "sidebar": "#0A080E",
            "sidebarBorder": "#40314F"
          }
        }
      }
    },
    "warmPaper": {
      "label": "Warm Paper",
      "description": "Warm clay and ochre accents with two coordinated light and dark surface treatments.",
      "light": {
        "primary": "#85592F",
        "primaryForeground": "#FFFFFF",
        "secondary": "#F0E8DA",
        "secondaryForeground": "#573D25",
        "accent": "#F6DDB0",
        "accentForeground": "#4C3415",
        "ring": "#875B32",
        "chart1": "#A9623F",
        "chart2": "#5D8178",
        "chart3": "#B17B3E",
        "chart4": "#657F99",
        "chart5": "#A95B58",
        "chart6": "#3B7F87",
        "chart7": "#6F648F",
        "chart8": "#718A3C",
        "sidebarPrimary": "#85592F",
        "sidebarPrimaryForeground": "#FFFFFF",
        "sidebarAccent": "#F0E8DA",
        "sidebarAccentForeground": "#573D25",
        "sidebarRing": "#875B32"
      },
      "dark": {
        "primary": "#E7B783",
        "primaryForeground": "#392410",
        "secondary": "#433426",
        "secondaryForeground": "#F2E7D8",
        "accent": "#5B4124",
        "accentForeground": "#F8E0B3",
        "ring": "#E7B783",
        "chart1": "#E5A17C",
        "chart2": "#91C1B1",
        "chart3": "#E0B477",
        "chart4": "#9CB8D2",
        "chart5": "#D98D88",
        "chart6": "#8DCAC3",
        "chart7": "#B9ACDC",
        "chart8": "#C0CF79",
        "sidebarPrimary": "#E7B783",
        "sidebarPrimaryForeground": "#392410",
        "sidebarAccent": "#2F291F",
        "sidebarAccentForeground": "#F1E7D7",
        "sidebarRing": "#E7B783"
      },
      "surfaceOptions": {
        "light": {
          "soft": {
            "background": "#FEFDFB",
            "border": "#E6DAC9",
            "card": "#FFFFFF",
            "popover": "#FFFFFF",
            "muted": "#F5EFE7",
            "input": "#9B8467",
            "sidebar": "#FBF8F2",
            "sidebarBorder": "#E9DDCC"
          },
          "tinted": {
            "background": "#F4EDE2",
            "border": "#DCCDB8",
            "card": "#F7F7F7",
            "popover": "#F7F7F7",
            "muted": "#ECE2D3",
            "input": "#927C61",
            "sidebar": "#F0E7D9",
            "sidebarBorder": "#DFD1BD"
          }
        },
        "dark": {
          "soft": {
            "background": "#181411",
            "border": "#55483A",
            "card": "#271F19",
            "popover": "#2F251D",
            "muted": "#312821",
            "input": "#897865",
            "sidebar": "#14100D",
            "sidebarBorder": "#3D3228"
          },
          "tinted": {
            "background": "#130C08",
            "border": "#694A30",
            "card": "#23190F",
            "popover": "#2E2115",
            "muted": "#352518",
            "input": "#A1815A",
            "sidebar": "#0E0906",
            "sidebarBorder": "#503723"
          }
        }
      }
    },
    "blueHorizon": {
      "label": "Blue Horizon",
      "description": "Clear blue accents, soft gold highlights, and two coordinated light and dark surface treatments.",
      "light": {
        "primary": "#315F9A",
        "primaryForeground": "#FFFFFF",
        "secondary": "#E5EDF8",
        "secondaryForeground": "#344B6D",
        "accent": "#F4E6C7",
        "accentForeground": "#5B4619",
        "ring": "#4A75B5",
        "chart1": "#397BC1",
        "chart2": "#3B8E80",
        "chart3": "#B77A32",
        "chart4": "#765CA9",
        "chart5": "#BE5A6C",
        "chart6": "#277F9A",
        "chart7": "#C35C3D",
        "chart8": "#5E7F36",
        "sidebarPrimary": "#315F9A",
        "sidebarPrimaryForeground": "#FFFFFF",
        "sidebarAccent": "#E5EDF8",
        "sidebarAccentForeground": "#344B6D",
        "sidebarRing": "#4A75B5"
      },
      "dark": {
        "primary": "#9CC4F3",
        "primaryForeground": "#17324F",
        "secondary": "#2A405B",
        "secondaryForeground": "#E7F0FA",
        "accent": "#54431F",
        "accentForeground": "#F1DCA7",
        "ring": "#9CC4F3",
        "chart1": "#8DC1FF",
        "chart2": "#77D3C0",
        "chart3": "#F0BD70",
        "chart4": "#BDA1F4",
        "chart5": "#F295A8",
        "chart6": "#77CEDA",
        "chart7": "#F19373",
        "chart8": "#B6D37C",
        "sidebarPrimary": "#9CC4F3",
        "sidebarPrimaryForeground": "#17324F",
        "sidebarAccent": "#22384F",
        "sidebarAccentForeground": "#E7F0FA",
        "sidebarRing": "#9CC4F3"
      },
      "surfaceOptions": {
        "light": {
          "soft": {
            "background": "#FEFEFF",
            "border": "#D4DFED",
            "card": "#FFFFFF",
            "popover": "#FFFFFF",
            "muted": "#F3F6FA",
            "input": "#798EA6",
            "sidebar": "#F9FBFD",
            "sidebarBorder": "#DCE5F1"
          },
          "tinted": {
            "background": "#E8F0F9",
            "border": "#C9D9EC",
            "card": "#F7F7F7",
            "popover": "#F7F7F7",
            "muted": "#DDE7F3",
            "input": "#6A83A3",
            "sidebar": "#E3ECF6",
            "sidebarBorder": "#CEDCEC"
          }
        },
        "dark": {
          "soft": {
            "background": "#0C141D",
            "border": "#41546A",
            "card": "#162332",
            "popover": "#1B2839",
            "muted": "#213041",
            "input": "#71869F",
            "sidebar": "#0B1119",
            "sidebarBorder": "#2E4055"
          },
          "tinted": {
            "background": "#07111E",
            "border": "#3B5877",
            "card": "#102035",
            "popover": "#152C45",
            "muted": "#1A2D44",
            "input": "#6D8CAE",
            "sidebar": "#050C16",
            "sidebarBorder": "#2F4A69"
          }
        }
      }
    }
  },
  "fontFamily": {
    "sans": [
      "Cairo",
      "sans-serif"
    ],
    "serif": [
      "Georgia",
      "serif"
    ],
    "mono": [
      "Menlo",
      "monospace"
    ]
  },
  "radius": "0.875rem",
  "spacing": "0.25rem"
} as const;

export type Tokens = typeof tokens;
export default tokens;
