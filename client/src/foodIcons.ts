import type { DishComponent, DishId } from '@couple-kitchen/shared';

// Crisp Overcooked-style illustrated vector SVGs for all 10 dishes (zero raw OS emojis on order tickets!)
export const DISH_SVGS: Record<DishId, string> = {
  classic_burger: `<svg viewBox="0 0 40 40" width="28" height="28">
    <ellipse cx="20" cy="31" rx="14" ry="5" fill="#d98a3c" stroke="#5c3214" stroke-width="2"/>
    <rect x="6" y="21" width="28" height="8" rx="4" fill="#6f3318" stroke="#3d1908" stroke-width="2"/>
    <polygon points="8,21 32,21 28,26 14,25" fill="#ffbe0b"/>
    <path d="M6 21 C6 10 34 10 34 21 Z" fill="#f4a649" stroke="#5c3214" stroke-width="2"/>
    <circle cx="15" cy="14" r="1.4" fill="#fff7e2"/><circle cx="22" cy="13" r="1.4" fill="#fff7e2"/><circle cx="26" cy="17" r="1.3" fill="#fff7e2"/>
  </svg>`,
  garden_burger: `<svg viewBox="0 0 40 40" width="28" height="28">
    <ellipse cx="20" cy="33" rx="14" ry="4.5" fill="#d98a3c" stroke="#5c3214" stroke-width="2"/>
    <path d="M5 27 Q10 23 15 27 Q20 23 25 27 Q30 23 35 27" fill="none" stroke="#52b788" stroke-width="4" stroke-linecap="round"/>
    <rect x="7" y="20" width="26" height="6" rx="3" fill="#6f3318" stroke="#3d1908" stroke-width="1.8"/>
    <rect x="8" y="17" width="24" height="4" rx="2" fill="#ef233c"/>
    <path d="M6 18 C6 8 34 8 34 18 Z" fill="#f4a649" stroke="#5c3214" stroke-width="2"/>
    <circle cx="15" cy="12" r="1.3" fill="#fff7e2"/><circle cx="24" cy="12" r="1.3" fill="#fff7e2"/>
  </svg>`,
  tomato_egg_rice: `<svg viewBox="0 0 40 40" width="28" height="28">
    <path d="M5 22 C5 34 35 34 35 22 Z" fill="#fffdf8" stroke="#5c3214" stroke-width="2"/>
    <ellipse cx="20" cy="22" rx="15" ry="6" fill="#fff8eb" stroke="#5c3214" stroke-width="1.8"/>
    <circle cx="15" cy="18" r="6" fill="#fffdf8" stroke="#d4c4b0" stroke-width="1.2"/>
    <circle cx="23" cy="18" r="6" fill="#ffbe0b" stroke="#c98a00" stroke-width="1.2"/>
    <circle cx="26" cy="21" r="4" fill="#ef233c"/>
    <circle cx="19" cy="22" r="3.5" fill="#ef233c"/>
  </svg>`,
  tomato_egg_soup: `<svg viewBox="0 0 40 40" width="28" height="28">
    <path d="M5 20 C5 34 35 34 35 20 Z" fill="#fffdf8" stroke="#5c3214" stroke-width="2"/>
    <ellipse cx="20" cy="20" rx="14" ry="6" fill="#ff5a36" stroke="#b52d14" stroke-width="1.8"/>
    <ellipse cx="16" cy="19" rx="4.5" ry="2" fill="#ffe66d"/>
    <ellipse cx="25" cy="21" rx="4" ry="1.8" fill="#ffe66d"/>
    <circle cx="20" cy="18" r="1.5" fill="#38b000"/>
  </svg>`,
  salmon_sushi: `<svg viewBox="0 0 40 40" width="28" height="28">
    <rect x="6" y="18" width="28" height="14" rx="6" fill="#fffdf8" stroke="#382218" stroke-width="2"/>
    <path d="M6 19 C10 11 30 11 34 19 C34 22 6 22 6 19 Z" fill="#ff784f" stroke="#a63c1c" stroke-width="2"/>
    <path d="M13 14 L16 20 M20 13 L23 20 M27 14 L29 19" stroke="#ffe5db" stroke-width="2" stroke-linecap="round"/>
    <rect x="17" y="14" width="6" height="18" fill="#163829"/>
  </svg>`,
  cucumber_roll: `<svg viewBox="0 0 40 40" width="28" height="28">
    <circle cx="14" cy="23" r="9" fill="#163829" stroke="#0d2219" stroke-width="1.8"/>
    <circle cx="14" cy="23" r="6.5" fill="#fffdf8"/>
    <circle cx="14" cy="23" r="3.4" fill="#52b788"/>
    <circle cx="26" cy="19" r="9" fill="#163829" stroke="#0d2219" stroke-width="1.8"/>
    <circle cx="26" cy="19" r="6.5" fill="#fffdf8"/>
    <circle cx="26" cy="19" r="3.4" fill="#52b788"/>
  </svg>`,
  combo_sushi: `<svg viewBox="0 0 40 40" width="28" height="28">
    <circle cx="13" cy="24" r="8" fill="#163829" stroke="#0d2219" stroke-width="1.8"/>
    <circle cx="13" cy="24" r="5.5" fill="#fffdf8"/><circle cx="13" cy="24" r="3" fill="#52b788"/>
    <circle cx="27" cy="24" r="8" fill="#163829" stroke="#0d2219" stroke-width="1.8"/>
    <circle cx="27" cy="24" r="5.5" fill="#fffdf8"/><circle cx="27" cy="24" r="3.2" fill="#ff784f"/>
    <circle cx="20" cy="14" r="8" fill="#163829" stroke="#0d2219" stroke-width="1.8"/>
    <circle cx="20" cy="14" r="5.5" fill="#fffdf8"/><circle cx="20" cy="14" r="3.2" fill="#ff784f"/>
  </svg>`,
  tomato_beef_hotpot: `<svg viewBox="0 0 40 40" width="28" height="28">
    <path d="M5 19 C5 34 35 34 35 19 Z" fill="#2b2d42" stroke="#161722" stroke-width="2"/>
    <ellipse cx="20" cy="19" rx="14" ry="6" fill="#c1121f" stroke="#ffd166" stroke-width="2"/>
    <rect x="11" y="16" width="9" height="5" rx="2" fill="#8d2b2b" stroke="#ffccd5" stroke-width="1"/>
    <circle cx="25" cy="18" r="3.5" fill="#ef233c"/>
  </svg>`,
  mushroom_shrimp_hotpot: `<svg viewBox="0 0 40 40" width="28" height="28">
    <path d="M5 19 C5 34 35 34 35 19 Z" fill="#2b2d42" stroke="#161722" stroke-width="2"/>
    <ellipse cx="20" cy="19" rx="14" ry="6" fill="#e9c46a" stroke="#ffd166" stroke-width="2"/>
    <circle cx="14" cy="18" r="3.8" fill="#8d5b4c"/>
    <circle cx="25" cy="18" r="4" fill="#ff8fab" stroke="#ff4d6d" stroke-width="1.2"/>
  </svg>`,
  deluxe_hotpot: `<svg viewBox="0 0 40 40" width="28" height="28">
    <path d="M4 19 C4 35 36 35 36 19 Z" fill="#2b2d42" stroke="#161722" stroke-width="2"/>
    <ellipse cx="20" cy="19" rx="15" ry="6.5" fill="#c1121f" stroke="#ffd166" stroke-width="2.2"/>
    <rect x="10" y="16" width="8" height="4.5" rx="2" fill="#8d2b2b"/>
    <circle cx="26" cy="18" r="3.8" fill="#ff8fab"/>
    <circle cx="19" cy="21" r="3.2" fill="#ffbe0b"/>
  </svg>`,
  margherita_pizza: `<svg viewBox="0 0 40 40" width="28" height="28">
    <circle cx="20" cy="21" r="15" fill="#e09f3e" stroke="#6c3d1e" stroke-width="2"/>
    <circle cx="20" cy="21" r="11.5" fill="#e63946"/>
    <circle cx="15" cy="17" r="3.4" fill="#fff8eb"/><circle cx="25" cy="18" r="3.2" fill="#fff8eb"/><circle cx="20" cy="26" r="3.4" fill="#fff8eb"/>
    <ellipse cx="20" cy="20" rx="2.5" ry="1.4" fill="#40916c" transform="rotate(-25 20 20)"/>
    <ellipse cx="15" cy="24" rx="2.2" ry="1.2" fill="#40916c" transform="rotate(30 15 24)"/>
  </svg>`,
  beef_pizza: `<svg viewBox="0 0 40 40" width="28" height="28">
    <circle cx="20" cy="21" r="15" fill="#e09f3e" stroke="#6c3d1e" stroke-width="2"/>
    <circle cx="20" cy="21" r="11.5" fill="#ffbe0b"/>
    <rect x="12" y="14" width="7" height="4" rx="1.8" fill="#7f2b20" transform="rotate(-20 15 16)"/>
    <rect x="21" y="16" width="7" height="4" rx="1.8" fill="#7f2b20" transform="rotate(24 24 18)"/>
    <rect x="15" y="23" width="8" height="4" rx="1.8" fill="#7f2b20" transform="rotate(10 19 25)"/>
  </svg>`,
  xiaolongbao: `<svg viewBox="0 0 40 40" width="28" height="28">
    <circle cx="20" cy="22" r="15" fill="#d4a373" stroke="#7f4f24" stroke-width="2"/>
    <circle cx="20" cy="22" r="12" fill="#bc8a5f"/>
    <circle cx="14" cy="24" r="5" fill="#fffdf8" stroke="#c9b8a3" stroke-width="1.4"/>
    <circle cx="26" cy="24" r="5" fill="#fffdf8" stroke="#c9b8a3" stroke-width="1.4"/>
    <circle cx="20" cy="15" r="5" fill="#fffdf8" stroke="#c9b8a3" stroke-width="1.4"/>
    <circle cx="14" cy="23" r="1.2" fill="#d4a373"/><circle cx="26" cy="23" r="1.2" fill="#d4a373"/><circle cx="20" cy="14" r="1.2" fill="#d4a373"/>
  </svg>`,
  shrimp_dumpling: `<svg viewBox="0 0 40 40" width="28" height="28">
    <circle cx="20" cy="22" r="15" fill="#d4a373" stroke="#7f4f24" stroke-width="2"/>
    <circle cx="20" cy="22" r="12" fill="#bc8a5f"/>
    <ellipse cx="14" cy="24" rx="5.5" ry="4" fill="#d8f3dc" stroke="#52b788" stroke-width="1.5"/>
    <ellipse cx="26" cy="24" rx="5.5" ry="4" fill="#d8f3dc" stroke="#52b788" stroke-width="1.5"/>
    <ellipse cx="20" cy="16" rx="5.5" ry="4" fill="#d8f3dc" stroke="#52b788" stroke-width="1.5"/>
    <circle cx="14" cy="24" r="2" fill="#ff758f"/><circle cx="26" cy="24" r="2" fill="#ff758f"/><circle cx="20" cy="16" r="2" fill="#ff758f"/>
  </svg>`,
};

export const COMP_BADGES: Record<DishComponent, { label: string; dot: string; prep?: string }> = {
  bun: { label: '面包', dot: '#f4a649' },
  nori: { label: '海苔', dot: '#163829' },
  lettuce_chopped: { label: '生菜', dot: '#52b788', prep: '🔪' },
  tomato_chopped: { label: '番茄', dot: '#ef233c', prep: '🔪' },
  salmon_chopped: { label: '三文鱼', dot: '#ff784f', prep: '🔪' },
  cucumber_chopped: { label: '黄瓜', dot: '#2d6a4f', prep: '🔪' },
  patty_cooked: { label: '肉饼', dot: '#6f3318', prep: '🍳' },
  rice_cooked: { label: '米饭', dot: '#e9ecef', prep: '🍲' },
  stir_fry_tomato_egg: { label: '番茄蛋', dot: '#ffbe0b', prep: '🍳' },
  tomato_egg_soup: { label: '蛋花汤', dot: '#ff5a36', prep: '🍲' },
  tomato_beef_hotpot: { label: '番茄肥牛', dot: '#c1121f', prep: '🍲' },
  mushroom_shrimp_hotpot: { label: '菌菇虾滑', dot: '#e9c46a', prep: '🍲' },
  deluxe_hotpot: { label: '全家福', dot: '#ff4d6d', prep: '🍲' },
  margherita_pizza: { label: '番茄芝士烤', dot: '#e63946', prep: '🔥' },
  beef_pizza: { label: '肥牛芝士烤', dot: '#ffbe0b', prep: '🔥' },
  xiaolongbao: { label: '肉馅蒸包', dot: '#fff8eb', prep: '🥟' },
  shrimp_dumpling: { label: '鲜虾蒸饺', dot: '#52b788', prep: '🥟' },
};
