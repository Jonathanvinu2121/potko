// Common dishes to start a menu from, without prices: a dish is taken over once it gets one
// (menuFrom in lib/setup.js). Two lists may add to the same category.
const veg = (...names) => names.map((name) => ({ name, veg: true }));
const non = (...names) => names.map((name) => ({ name, veg: false })); // meat, fish or egg

export const STARTER_MENUS = [
  {
    key: 'north',
    name: 'North Indian',
    categories: [
      { name: 'Starters', dishes: [...veg('Paneer Tikka', 'Hara Bhara Kebab', 'Tandoori Mushroom'), ...non('Chicken Tikka', 'Tandoori Chicken', 'Mutton Seekh Kebab')] },
      { name: 'Main Course', dishes: [...veg('Paneer Butter Masala', 'Palak Paneer', 'Dal Makhani', 'Dal Tadka', 'Chana Masala', 'Aloo Gobi'), ...non('Butter Chicken', 'Chicken Curry', 'Mutton Rogan Josh')] },
      { name: 'Breads', dishes: veg('Tandoori Roti', 'Butter Naan', 'Garlic Naan', 'Laccha Paratha') },
      { name: 'Rice and Biryani', dishes: [...veg('Steamed Rice', 'Jeera Rice', 'Veg Biryani'), ...non('Chicken Biryani', 'Mutton Biryani')] },
    ],
  },
  {
    key: 'south',
    name: 'South Indian',
    categories: [
      { name: 'Dosa and Idli', dishes: veg('Idli', 'Medu Vada', 'Plain Dosa', 'Masala Dosa', 'Rava Dosa', 'Onion Uttapam', 'Upma') },
      { name: 'Rice and Meals', dishes: veg('South Indian Thali', 'Sambar Rice', 'Lemon Rice', 'Curd Rice') },
    ],
  },
  {
    key: 'chinese',
    name: 'Chinese',
    categories: [
      { name: 'Soups', dishes: [...veg('Hot and Sour Soup', 'Sweet Corn Soup', 'Tomato Soup'), ...non('Chicken Clear Soup')] },
      { name: 'Chinese Starters', dishes: [...veg('Veg Spring Roll', 'Veg Manchurian', 'Chilli Paneer'), ...non('Chilli Chicken', 'Chicken Manchurian')] },
      { name: 'Noodles and Fried Rice', dishes: [...veg('Veg Hakka Noodles', 'Veg Fried Rice'), ...non('Egg Fried Rice', 'Chicken Hakka Noodles', 'Chicken Fried Rice')] },
    ],
  },
  {
    key: 'cafe',
    name: 'Café',
    categories: [
      { name: 'Breakfast', dishes: [...veg('Poha', 'Aloo Paratha', 'Buttered Toast'), ...non('Masala Omelette', 'Bread Omelette')] },
      { name: 'Sandwiches and Burgers', dishes: [...veg('Veg Grilled Sandwich', 'Cheese Sandwich', 'Veg Burger'), ...non('Chicken Sandwich', 'Chicken Burger')] },
      { name: 'Pizza and Pasta', dishes: veg('Margherita Pizza', 'Farmhouse Pizza', 'White Sauce Pasta', 'Red Sauce Pasta') },
      { name: 'Snacks', dishes: veg('French Fries', 'Garlic Bread', 'Samosa', 'Pav Bhaji') },
    ],
  },
  {
    key: 'drinks',
    name: 'Drinks and sweets',
    categories: [
      { name: 'Hot Drinks', dishes: veg('Masala Chai', 'Filter Coffee', 'Cappuccino', 'Green Tea') },
      { name: 'Cold Drinks', dishes: veg('Sweet Lassi', 'Masala Chaas', 'Fresh Lime Soda', 'Cold Coffee', 'Soft Drink', 'Mineral Water') },
      { name: 'Desserts', dishes: veg('Gulab Jamun', 'Rasmalai', 'Gajar Halwa', 'Kulfi', 'Ice Cream') },
    ],
  },
];
