export const STOCK_IMAGES = {
  chicken_handi:
    'https://images.pexels.com/photos/29684985/pexels-photo-29684985.jpeg?auto=compress&cs=tinysrgb&w=800',
  chicken_curry:
    'https://images.pexels.com/photos/38400477/pexels-photo-38400477.jpeg?auto=compress&cs=tinysrgb&w=800',
  butter_chicken:
    'https://images.pexels.com/photos/40262820/pexels-photo-40262820.jpeg?auto=compress&cs=tinysrgb&w=800',
  prawn_crab:
    'https://images.pexels.com/photos/32561808/pexels-photo-32561808.jpeg?auto=compress&cs=tinysrgb&w=800',
  mutton_egg:
    'https://images.pexels.com/photos/34217292/pexels-photo-34217292.jpeg?auto=compress&cs=tinysrgb&w=800',
  fish_curry:
    'https://images.pexels.com/photos/35532834/pexels-photo-35532834.jpeg?auto=compress&cs=tinysrgb&w=800',
  fish_masala:
    'https://images.pexels.com/photos/35532828/pexels-photo-35532828.jpeg?auto=compress&cs=tinysrgb&w=800',
  tandoor_chicken:
    'https://images.pexels.com/photos/36701439/pexels-photo-36701439.jpeg?auto=compress&cs=tinysrgb&w=800',
  tikka_kabab:
    'https://images.pexels.com/photos/29173114/pexels-photo-29173114.jpeg?auto=compress&cs=tinysrgb&w=800',
  seafood_grill:
    'https://images.pexels.com/photos/39853119/pexels-photo-39853119.jpeg?auto=compress&cs=tinysrgb&w=800',
  soup_spicy:
    'https://images.pexels.com/photos/39999813/pexels-photo-39999813.jpeg?auto=compress&cs=tinysrgb&w=800',
  soup_veg:
    'https://images.pexels.com/photos/31109626/pexels-photo-31109626.jpeg?auto=compress&cs=tinysrgb&w=800',
  soup_noodle:
    'https://images.pexels.com/photos/35936298/pexels-photo-35936298.jpeg?auto=compress&cs=tinysrgb&w=800',
  fried_rice_nonveg:
    'https://images.pexels.com/photos/38340143/pexels-photo-38340143.jpeg?auto=compress&cs=tinysrgb&w=800',
  fried_rice_egg:
    'https://images.pexels.com/photos/32845321/pexels-photo-32845321.jpeg?auto=compress&cs=tinysrgb&w=800',
  fried_rice_veg:
    'https://images.pexels.com/photos/30392941/pexels-photo-30392941.jpeg?auto=compress&cs=tinysrgb&w=800',
  noodles_veg:
    'https://images.pexels.com/photos/34170981/pexels-photo-34170981.jpeg?auto=compress&cs=tinysrgb&w=800',
  noodles_nonveg:
    'https://images.pexels.com/photos/40690437/pexels-photo-40690437.jpeg?auto=compress&cs=tinysrgb&w=800',
  veg_starter:
    'https://images.pexels.com/photos/28674562/pexels-photo-28674562.jpeg?auto=compress&cs=tinysrgb&w=800',
  crispy_potato:
    'https://images.pexels.com/photos/31150217/pexels-photo-31150217.jpeg?auto=compress&cs=tinysrgb&w=800',
  veg_curry:
    'https://images.pexels.com/photos/28674559/pexels-photo-28674559.jpeg?auto=compress&cs=tinysrgb&w=800',
  chilli_chicken:
    'https://images.pexels.com/photos/29631422/pexels-photo-29631422.jpeg?auto=compress&cs=tinysrgb&w=800',
  chicken_dry:
    'https://images.pexels.com/photos/35532826/pexels-photo-35532826.jpeg?auto=compress&cs=tinysrgb&w=800',
  veg_thali:
    'https://images.pexels.com/photos/39477971/pexels-photo-39477971.jpeg?auto=compress&cs=tinysrgb&w=800',
  nonveg_thali:
    'https://images.pexels.com/photos/40986378/pexels-photo-40986378.jpeg?auto=compress&cs=tinysrgb&w=800',
} as const;

export type StockImageKey = keyof typeof STOCK_IMAGES;

export interface RawMaaMenuItem {
  category: string;
  name: string;
  portion: string;
  price_inr: number;
  is_veg: boolean;
  img: StockImageKey;
}

export const RAW_MAA_MENU: RawMaaMenuItem[] = [
  { category: 'Indian Main Course Non-Veg', name: 'Special Handi Chicken', portion: '7 pcs', price_inr: 250, is_veg: false, img: 'chicken_handi' },
  { category: 'Indian Main Course Non-Veg', name: 'Chicken Do Pyaza', portion: '6 pcs', price_inr: 230, is_veg: false, img: 'chicken_curry' },
  { category: 'Indian Main Course Non-Veg', name: 'Chicken Tikka Makhanwala', portion: 'Full', price_inr: 260, is_veg: false, img: 'butter_chicken' },
  { category: 'Indian Main Course Non-Veg', name: 'Chicken Curry', portion: '5 pcs', price_inr: 190, is_veg: false, img: 'chicken_curry' },
  { category: 'Indian Main Course Non-Veg', name: 'Chicken Kassa', portion: '5 pcs', price_inr: 200, is_veg: false, img: 'chicken_handi' },
  { category: 'Indian Main Course Non-Veg', name: 'Chicken Masala', portion: '5 pcs', price_inr: 200, is_veg: false, img: 'chicken_curry' },
  { category: 'Indian Main Course Non-Veg', name: 'Crab Kassa', portion: 'Full', price_inr: 300, is_veg: false, img: 'prawn_crab' },
  { category: 'Indian Main Course Non-Veg', name: 'Crab Masala', portion: 'Full', price_inr: 300, is_veg: false, img: 'prawn_crab' },
  { category: 'Indian Main Course Non-Veg', name: 'Egg Bhurji', portion: 'Full', price_inr: 80, is_veg: false, img: 'mutton_egg' },
  { category: 'Indian Main Course Non-Veg', name: 'Egg Bhurji Curry', portion: 'Full', price_inr: 100, is_veg: false, img: 'mutton_egg' },
  { category: 'Indian Main Course Non-Veg', name: 'Egg Masala', portion: '2 pcs', price_inr: 90, is_veg: false, img: 'mutton_egg' },
  { category: 'Indian Main Course Non-Veg', name: 'Egg Tadka (Full)', portion: 'Full', price_inr: 130, is_veg: false, img: 'mutton_egg' },
  { category: 'Indian Main Course Non-Veg', name: 'Egg Tadka (Half)', portion: 'Half', price_inr: 70, is_veg: false, img: 'mutton_egg' },
  { category: 'Indian Main Course Non-Veg', name: 'Fish Curry', portion: '2 pcs', price_inr: 130, is_veg: false, img: 'fish_curry' },
  { category: 'Indian Main Course Non-Veg', name: 'Fish Jhal', portion: '2 pcs', price_inr: 140, is_veg: false, img: 'fish_curry' },
  { category: 'Indian Main Course Non-Veg', name: 'Fish Kalia (Katla/Rohu)', portion: '2 pcs', price_inr: 160, is_veg: false, img: 'fish_masala' },
  { category: 'Indian Main Course Non-Veg', name: 'Boneless Fish Masala', portion: 'Full', price_inr: 250, is_veg: false, img: 'fish_masala' },
  { category: 'Indian Main Course Non-Veg', name: 'Fish Potato Curry', portion: 'Full', price_inr: 150, is_veg: false, img: 'fish_curry' },
  { category: 'Indian Main Course Non-Veg', name: 'Kadai Prawn', portion: 'Full', price_inr: 300, is_veg: false, img: 'prawn_crab' },
  { category: 'Indian Main Course Non-Veg', name: 'Fish Tikka Masala', portion: 'Full', price_inr: 250, is_veg: false, img: 'fish_masala' },
  { category: 'Indian Main Course Non-Veg', name: 'Kadai Chicken', portion: '6 pcs', price_inr: 250, is_veg: false, img: 'chicken_handi' },
  { category: 'Indian Main Course Non-Veg', name: 'Chicken Butter Masala', portion: '6 pcs', price_inr: 250, is_veg: false, img: 'butter_chicken' },
  { category: 'Indian Main Course Non-Veg', name: 'Mutton Handi', portion: '6 pcs', price_inr: 380, is_veg: false, img: 'mutton_egg' },
  { category: 'Indian Main Course Non-Veg', name: 'Murgh Musallam', portion: 'Full', price_inr: 300, is_veg: false, img: 'butter_chicken' },
  { category: 'Indian Main Course Non-Veg', name: 'Chicken Keema Masala', portion: 'Full', price_inr: 320, is_veg: false, img: 'chicken_handi' },
  { category: 'Indian Main Course Non-Veg', name: 'Mutton Hyderabadi', portion: 'Full', price_inr: 320, is_veg: false, img: 'mutton_egg' },
  { category: 'Indian Main Course Non-Veg', name: 'Mutton Rogan Josh', portion: 'Full', price_inr: 320, is_veg: false, img: 'mutton_egg' },
  { category: 'Indian Main Course Non-Veg', name: 'Mutton Masala', portion: 'Full', price_inr: 320, is_veg: false, img: 'mutton_egg' },
  { category: 'Indian Main Course Non-Veg', name: 'Mutton Potato Curry', portion: 'Full', price_inr: 320, is_veg: false, img: 'mutton_egg' },

  { category: 'Non-Veg Tandoor Items', name: 'Tangdi Chicken', portion: 'Full', price_inr: 300, is_veg: false, img: 'tandoor_chicken' },
  { category: 'Non-Veg Tandoor Items', name: 'Chicken Tangdi Kabab', portion: 'Full', price_inr: 250, is_veg: false, img: 'tandoor_chicken' },
  { category: 'Non-Veg Tandoor Items', name: 'Fish Tikka', portion: 'Full', price_inr: 250, is_veg: false, img: 'tikka_kabab' },
  { category: 'Non-Veg Tandoor Items', name: 'Fish Lahori Tikka', portion: 'Full', price_inr: 250, is_veg: false, img: 'tikka_kabab' },
  { category: 'Non-Veg Tandoor Items', name: 'Fish Hariyali Tikka', portion: 'Full', price_inr: 250, is_veg: false, img: 'tikka_kabab' },
  { category: 'Non-Veg Tandoor Items', name: 'Fish Malai Tikka', portion: 'Full', price_inr: 300, is_veg: false, img: 'tikka_kabab' },
  { category: 'Non-Veg Tandoor Items', name: 'Fish Lemon Tikka', portion: 'Full', price_inr: 250, is_veg: false, img: 'tikka_kabab' },
  { category: 'Non-Veg Tandoor Items', name: 'Fish Platter', portion: 'Full', price_inr: 500, is_veg: false, img: 'seafood_grill' },
  { category: 'Non-Veg Tandoor Items', name: 'Whole Chicken Tandoor', portion: 'Whole', price_inr: 600, is_veg: false, img: 'tandoor_chicken' },
  { category: 'Non-Veg Tandoor Items', name: 'Gulmohar Tangdi Kabab', portion: 'Full', price_inr: 300, is_veg: false, img: 'tandoor_chicken' },
  { category: 'Non-Veg Tandoor Items', name: 'Murg Makhmali Kabab', portion: 'Full', price_inr: 280, is_veg: false, img: 'tikka_kabab' },
  { category: 'Non-Veg Tandoor Items', name: 'Chicken Tikka', portion: 'Full', price_inr: 230, is_veg: false, img: 'tikka_kabab' },
  { category: 'Non-Veg Tandoor Items', name: 'Chicken Achari Tikka', portion: 'Full', price_inr: 230, is_veg: false, img: 'tikka_kabab' },
  { category: 'Non-Veg Tandoor Items', name: 'Chicken Malai Tikka', portion: 'Full', price_inr: 240, is_veg: false, img: 'tikka_kabab' },
  { category: 'Non-Veg Tandoor Items', name: 'Chicken Lahori Tikka', portion: 'Full', price_inr: 230, is_veg: false, img: 'tikka_kabab' },
  { category: 'Non-Veg Tandoor Items', name: 'Mutton Banjara Kabab', portion: 'Full', price_inr: 400, is_veg: false, img: 'tikka_kabab' },
  { category: 'Non-Veg Tandoor Items', name: 'Mutton Chapali Kabab', portion: 'Full', price_inr: 400, is_veg: false, img: 'tikka_kabab' },
  { category: 'Non-Veg Tandoor Items', name: 'Mutton Seekh Kabab', portion: 'Full', price_inr: 400, is_veg: false, img: 'tikka_kabab' },
  { category: 'Non-Veg Tandoor Items', name: 'Chicken Seekh Kabab', portion: 'Full', price_inr: 300, is_veg: false, img: 'tikka_kabab' },
  { category: 'Non-Veg Tandoor Items', name: 'Prawn Tikka', portion: 'Full', price_inr: 250, is_veg: false, img: 'seafood_grill' },
  { category: 'Non-Veg Tandoor Items', name: 'Pomfret Tandoor', portion: 'Full', price_inr: 300, is_veg: false, img: 'seafood_grill' },
  { category: 'Non-Veg Tandoor Items', name: 'Tandoor Chicken (Half)', portion: 'Half', price_inr: 260, is_veg: false, img: 'tandoor_chicken' },
  { category: 'Non-Veg Tandoor Items', name: 'Tandoor Chicken (Full)', portion: 'Full', price_inr: 500, is_veg: false, img: 'tandoor_chicken' },

  { category: 'Soup', name: 'Burnt Garlic Soup (Veg)', portion: 'Bowl', price_inr: 90, is_veg: true, img: 'soup_spicy' },
  { category: 'Soup', name: 'Burnt Garlic Soup (Non-Veg)', portion: 'Bowl', price_inr: 120, is_veg: false, img: 'soup_spicy' },
  { category: 'Soup', name: 'Hot & Sour Soup (Veg)', portion: 'Bowl', price_inr: 60, is_veg: true, img: 'soup_spicy' },
  { category: 'Soup', name: 'Hot & Sour Soup (Non-Veg)', portion: 'Bowl', price_inr: 80, is_veg: false, img: 'soup_spicy' },
  { category: 'Soup', name: 'Lemon Coriander Soup (Veg)', portion: 'Bowl', price_inr: 60, is_veg: true, img: 'soup_veg' },
  { category: 'Soup', name: 'Lemon Coriander Soup (Non-Veg)', portion: 'Bowl', price_inr: 110, is_veg: false, img: 'soup_spicy' },
  { category: 'Soup', name: 'Sweet Corn Soup (Veg)', portion: 'Bowl', price_inr: 80, is_veg: true, img: 'soup_veg' },
  { category: 'Soup', name: 'Sweet Corn Soup (Non-Veg)', portion: 'Bowl', price_inr: 90, is_veg: false, img: 'soup_spicy' },
  { category: 'Soup', name: 'Cream of Mushroom Soup (Veg)', portion: 'Bowl', price_inr: 90, is_veg: true, img: 'soup_veg' },
  { category: 'Soup', name: 'Cream of Mushroom Soup (Non-Veg)', portion: 'Bowl', price_inr: 100, is_veg: false, img: 'soup_spicy' },
  { category: 'Soup', name: 'Cream of Tomato Soup (Veg)', portion: 'Bowl', price_inr: 60, is_veg: true, img: 'soup_veg' },
  { category: 'Soup', name: 'Cream of Tomato Soup (Non-Veg)', portion: 'Bowl', price_inr: 80, is_veg: false, img: 'soup_veg' },
  { category: 'Soup', name: 'Veg Clear Soup', portion: 'Bowl', price_inr: 60, is_veg: true, img: 'soup_veg' },
  { category: 'Soup', name: 'Clear Soup (Non-Veg)', portion: 'Bowl', price_inr: 80, is_veg: false, img: 'soup_spicy' },
  { category: 'Soup', name: 'Talumein Soup (Veg)', portion: 'Bowl', price_inr: 70, is_veg: true, img: 'soup_noodle' },
  { category: 'Soup', name: 'Talumein Soup (Non-Veg)', portion: 'Bowl', price_inr: 90, is_veg: false, img: 'soup_noodle' },

  { category: 'Chinese Rice Items', name: 'Chicken Fried Rice', portion: 'Full', price_inr: 150, is_veg: false, img: 'fried_rice_nonveg' },
  { category: 'Chinese Rice Items', name: 'Egg Fried Rice', portion: 'Full', price_inr: 130, is_veg: false, img: 'fried_rice_egg' },
  { category: 'Chinese Rice Items', name: 'Veg Fried Rice', portion: 'Full', price_inr: 110, is_veg: true, img: 'fried_rice_veg' },
  { category: 'Chinese Rice Items', name: 'Paneer Fried Rice', portion: 'Full', price_inr: 150, is_veg: true, img: 'fried_rice_veg' },
  { category: 'Chinese Rice Items', name: 'Mix Fried Rice (Egg, Chicken, Prawn)', portion: 'Full', price_inr: 170, is_veg: false, img: 'fried_rice_egg' },
  { category: 'Chinese Rice Items', name: 'Triple Veg Fried Rice', portion: 'Full', price_inr: 200, is_veg: true, img: 'fried_rice_veg' },
  { category: 'Chinese Rice Items', name: 'Triple Non-Veg Fried Rice', portion: 'Full', price_inr: 250, is_veg: false, img: 'fried_rice_nonveg' },
  { category: 'Chinese Rice Items', name: 'Schezwan Fried Rice', portion: 'Full', price_inr: 180, is_veg: true, img: 'fried_rice_nonveg' },

  { category: 'Chinese Main Course (Noodles)', name: 'Chilli Garlic Hakka Noodles', portion: 'Full', price_inr: 150, is_veg: true, img: 'noodles_veg' },
  { category: 'Chinese Main Course (Noodles)', name: 'Veg Hakka Noodles', portion: 'Full', price_inr: 120, is_veg: true, img: 'noodles_veg' },
  { category: 'Chinese Main Course (Noodles)', name: 'Non-Veg Hakka Noodles', portion: 'Full', price_inr: 140, is_veg: false, img: 'noodles_nonveg' },
  { category: 'Chinese Main Course (Noodles)', name: 'Egg Hakka Noodles', portion: 'Full', price_inr: 130, is_veg: false, img: 'noodles_nonveg' },

  { category: 'Chinese Starters (Veg)', name: 'American Corn Salt & Pepper', portion: 'Full', price_inr: 200, is_veg: true, img: 'veg_starter' },
  { category: 'Chinese Starters (Veg)', name: 'Dry Chana', portion: 'Full', price_inr: 150, is_veg: true, img: 'veg_starter' },
  { category: 'Chinese Starters (Veg)', name: 'Chilli Garlic Paneer', portion: 'Full', price_inr: 230, is_veg: true, img: 'veg_starter' },
  { category: 'Chinese Starters (Veg)', name: 'Mushroom Chilli', portion: 'Full', price_inr: 220, is_veg: true, img: 'veg_starter' },
  { category: 'Chinese Starters (Veg)', name: 'Paneer Chilli', portion: 'Full', price_inr: 210, is_veg: true, img: 'veg_starter' },
  { category: 'Chinese Starters (Veg)', name: 'Gobi Chilli Baby Corn Plain', portion: 'Full', price_inr: 200, is_veg: true, img: 'veg_starter' },
  { category: 'Chinese Starters (Veg)', name: 'Gobi Chilli', portion: 'Full', price_inr: 150, is_veg: true, img: 'veg_starter' },
  { category: 'Chinese Starters (Veg)', name: 'Crispy Chilli Potato', portion: 'Full', price_inr: 150, is_veg: true, img: 'crispy_potato' },
  { category: 'Chinese Starters (Veg)', name: 'Honey Chilli Potato', portion: 'Full', price_inr: 160, is_veg: true, img: 'crispy_potato' },
  { category: 'Chinese Starters (Veg)', name: 'Devil Mushroom', portion: 'Full', price_inr: 220, is_veg: true, img: 'veg_starter' },
  { category: 'Chinese Starters (Veg)', name: 'Golden Fried Baby Corn', portion: 'Full', price_inr: 200, is_veg: true, img: 'crispy_potato' },
  { category: 'Chinese Starters (Veg)', name: 'Boiled Veg', portion: 'Full', price_inr: 150, is_veg: true, img: 'veg_starter' },
  { category: 'Chinese Starters (Veg)', name: 'Lovely Corn', portion: 'Full', price_inr: 200, is_veg: true, img: 'veg_starter' },
  { category: 'Chinese Starters (Veg)', name: 'Mushroom Special', portion: 'Full', price_inr: 200, is_veg: true, img: 'veg_starter' },
  { category: 'Chinese Starters (Veg)', name: 'Mushroom Manchurian', portion: 'Full', price_inr: 210, is_veg: true, img: 'veg_starter' },
  { category: 'Chinese Starters (Veg)', name: 'Paneer 65', portion: 'Full', price_inr: 220, is_veg: true, img: 'veg_starter' },
  { category: 'Chinese Starters (Veg)', name: 'Paneer Majestic', portion: 'Full', price_inr: 250, is_veg: true, img: 'veg_starter' },
  { category: 'Chinese Starters (Veg)', name: 'Veg 65', portion: 'Full', price_inr: 180, is_veg: true, img: 'veg_starter' },
  { category: 'Chinese Starters (Veg)', name: 'Finger Chips', portion: 'Full', price_inr: 120, is_veg: true, img: 'crispy_potato' },

  { category: 'Indian Starter Veg', name: 'Kaju Fry', portion: 'Full', price_inr: 200, is_veg: true, img: 'veg_starter' },
  { category: 'Indian Starter Veg', name: 'Peanut Masala', portion: 'Full', price_inr: 140, is_veg: true, img: 'veg_starter' },

  { category: 'Indian Main Course Veg', name: 'Green Peas & Dry Fry', portion: 'Full', price_inr: 100, is_veg: true, img: 'veg_starter' },
  { category: 'Indian Main Course Veg', name: 'Bhindi Masala', portion: 'Full', price_inr: 100, is_veg: true, img: 'veg_starter' },
  { category: 'Indian Main Course Veg', name: 'Kadai Mushroom', portion: 'Full', price_inr: 200, is_veg: true, img: 'veg_curry' },
  { category: 'Indian Main Course Veg', name: 'Kadai Paneer', portion: 'Full', price_inr: 200, is_veg: true, img: 'veg_curry' },
  { category: 'Indian Main Course Veg', name: 'Kadai Veg', portion: 'Full', price_inr: 170, is_veg: true, img: 'veg_curry' },
  { category: 'Indian Main Course Veg', name: 'Kaju Curry', portion: 'Full', price_inr: 250, is_veg: true, img: 'veg_curry' },
  { category: 'Indian Main Course Veg', name: 'Methi Matar Malai', portion: 'Full', price_inr: 200, is_veg: true, img: 'veg_curry' },
  { category: 'Indian Main Course Veg', name: 'Mushroom Do Pyaza', portion: 'Full', price_inr: 220, is_veg: true, img: 'veg_curry' },
  { category: 'Indian Main Course Veg', name: 'Paneer Butter Masala', portion: 'Full', price_inr: 220, is_veg: true, img: 'veg_curry' },
  { category: 'Indian Main Course Veg', name: 'Paneer Corn Chatpata', portion: 'Full', price_inr: 230, is_veg: true, img: 'veg_curry' },
  { category: 'Indian Main Course Veg', name: 'Paneer Kolhapuri', portion: 'Full', price_inr: 250, is_veg: true, img: 'veg_curry' },
  { category: 'Indian Main Course Veg', name: 'Paneer Lababdar', portion: 'Full', price_inr: 220, is_veg: true, img: 'veg_curry' },
  { category: 'Indian Main Course Veg', name: 'Paneer Lazeez', portion: 'Full', price_inr: 240, is_veg: true, img: 'veg_curry' },
  { category: 'Indian Main Course Veg', name: 'Paneer Makhanwala', portion: 'Full', price_inr: 250, is_veg: true, img: 'veg_curry' },
  { category: 'Indian Main Course Veg', name: 'Matar Paneer', portion: 'Full', price_inr: 200, is_veg: true, img: 'veg_curry' },
  { category: 'Indian Main Course Veg', name: 'Aloo Gobi', portion: 'Full', price_inr: 160, is_veg: true, img: 'veg_starter' },
  { category: 'Indian Main Course Veg', name: 'Aloo Posto', portion: 'Full', price_inr: 150, is_veg: true, img: 'veg_starter' },
  { category: 'Indian Main Course Veg', name: 'Chana Masala', portion: 'Full', price_inr: 140, is_veg: true, img: 'veg_curry' },
  { category: 'Indian Main Course Veg', name: 'Shahi Paneer', portion: 'Full', price_inr: 220, is_veg: true, img: 'veg_curry' },
  { category: 'Indian Main Course Veg', name: 'Tawa Veg', portion: 'Full', price_inr: 140, is_veg: true, img: 'veg_starter' },
  { category: 'Indian Main Course Veg', name: 'Mix Veg', portion: 'Full', price_inr: 180, is_veg: true, img: 'veg_curry' },
  { category: 'Indian Main Course Veg', name: 'Veg Hyderabadi', portion: 'Full', price_inr: 200, is_veg: true, img: 'veg_curry' },

  { category: 'Sea Food & Fish', name: 'Pomfret Curry', portion: 'Full', price_inr: 300, is_veg: false, img: 'fish_curry' },
  { category: 'Sea Food & Fish', name: 'Pomfret Tel Jhal', portion: 'Full', price_inr: 300, is_veg: false, img: 'fish_masala' },
  { category: 'Sea Food & Fish', name: 'Prawn Curry', portion: 'Full', price_inr: 300, is_veg: false, img: 'prawn_crab' },
  { category: 'Sea Food & Fish', name: 'Prawn Masala', portion: 'Full', price_inr: 320, is_veg: false, img: 'prawn_crab' },
  { category: 'Sea Food & Fish', name: 'Prawn Kadai', portion: 'Full', price_inr: 350, is_veg: false, img: 'prawn_crab' },
  { category: 'Sea Food & Fish', name: 'Prawn Malai Curry', portion: 'Full', price_inr: 350, is_veg: false, img: 'prawn_crab' },
  { category: 'Sea Food & Fish', name: 'Rara Chicken', portion: 'Full', price_inr: 250, is_veg: false, img: 'chicken_handi' },
  { category: 'Sea Food & Fish', name: 'Chicken Hyderabadi', portion: 'Full', price_inr: 220, is_veg: false, img: 'chicken_curry' },

  { category: 'Chinese Non-Veg Starters', name: 'Chicken Chilli', portion: 'Full', price_inr: 220, is_veg: false, img: 'chilli_chicken' },
  { category: 'Chinese Non-Veg Starters', name: 'Chicken 65', portion: 'Full', price_inr: 220, is_veg: false, img: 'chicken_dry' },
  { category: 'Chinese Non-Veg Starters', name: 'Dragon Chicken', portion: 'Full', price_inr: 250, is_veg: false, img: 'chilli_chicken' },
  { category: 'Chinese Non-Veg Starters', name: 'Chicken Salt & Pepper', portion: 'Full', price_inr: 220, is_veg: false, img: 'chicken_dry' },
  { category: 'Chinese Non-Veg Starters', name: 'Chicken Majestic', portion: 'Full', price_inr: 250, is_veg: false, img: 'chicken_dry' },
  { category: 'Chinese Non-Veg Starters', name: 'Chicken Dry Fry', portion: 'Full', price_inr: 200, is_veg: false, img: 'chicken_dry' },
  { category: 'Chinese Non-Veg Starters', name: 'Chicken Lollipop', portion: 'Full', price_inr: 220, is_veg: false, img: 'chilli_chicken' },
  { category: 'Chinese Non-Veg Starters', name: 'Chicken Drumstick', portion: 'Full', price_inr: 250, is_veg: false, img: 'chicken_dry' },
  { category: 'Chinese Non-Veg Starters', name: 'Fish Chilli', portion: 'Full', price_inr: 220, is_veg: false, img: 'chilli_chicken' },
  { category: 'Chinese Non-Veg Starters', name: 'Prawn Chilli', portion: 'Full', price_inr: 300, is_veg: false, img: 'seafood_grill' },

  { category: 'Thali Items', name: 'Veg Thali', portion: '1 Plate', price_inr: 80, is_veg: true, img: 'veg_thali' },
  { category: 'Thali Items', name: 'Chicken Thali', portion: '1 Plate', price_inr: 150, is_veg: false, img: 'nonveg_thali' },
  { category: 'Thali Items', name: 'Mutton Thali', portion: '1 Plate', price_inr: 350, is_veg: false, img: 'nonveg_thali' },
  { category: 'Thali Items', name: 'Fish Thali', portion: '1 Plate', price_inr: 160, is_veg: false, img: 'nonveg_thali' },
];

export const MAA_MENU_SEED = RAW_MAA_MENU.map(item => ({
  category: item.category,
  name: item.name,
  portion: item.portion,
  price_paise: item.price_inr * 100,
  is_veg: item.is_veg,
  image_url: STOCK_IMAGES[item.img],
}));
