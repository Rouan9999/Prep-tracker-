// The food library. Every number is from the USDA's food tables (Standard Reference 28, and SR Legacy where it was updated),
// for 100 g of the part that gets eaten.
// [USDA number, name, group, calories, protein, carbs, fat, drawing, other words to find it by,
//  what gets thrown away, that part's share of the weight in %, whether people usually weigh it with that still on]
// prettier-ignore
export const FOODS = [
  ['09040', 'Banana', 'fruit', 89, 1.09, 22.84, 0.33, 'long #f2cf4b', '', 'peel', 36, 1],
  ['09003', 'Apple', 'fruit', 52, 0.26, 13.81, 0.17, 'round #cf3b36', 'gala fuji honeycrisp granny smith', 'core', 10, 1],
  ['09200', 'Orange', 'fruit', 47, 0.94, 11.75, 0.12, 'cut #f08a24 #ffb04f', 'navel valencia', 'peel', 27, 1],
  ['09433', 'Clementine', 'fruit', 47, 0.85, 12.02, 0.15, 'cut #ee7d1c #ffa53f', 'cutie halo mandarin', 'peel', 23, 1],
  ['09218', 'Tangerine', 'fruit', 53, 0.81, 13.34, 0.31, 'cut #ea6f1a #ff9a38', 'mandarin', 'peel', 26, 1],
  ['09316', 'Strawberries', 'fruit', 32, 0.67, 7.68, 0.3, 'straw #dd2f38', 'berry'],
  ['09050', 'Blueberries', 'fruit', 57, 0.74, 14.49, 0.33, 'bunch #4a5aa8', 'berry'],
  ['09053', 'Wild blueberries, frozen', 'fruit', 57, 0, 13.85, 0.16, 'bunch #35407f', 'berry'],
  ['09302', 'Raspberries', 'fruit', 52, 1.2, 11.94, 0.65, 'bunch #d4406a', 'berry'],
  ['09042', 'Blackberries', 'fruit', 43, 1.39, 9.61, 0.49, 'bunch #3b2a4a', 'berry'],
  ['09318', 'Strawberries, frozen', 'fruit', 35, 0.43, 9.13, 0.11, 'straw #cf5058', 'berry'],
  ['09132', 'Grapes', 'fruit', 69, 0.72, 18.1, 0.16, 'bunch #8bb04a', 'red green'],
  ['09070', 'Cherries', 'fruit', 63, 1.06, 16.01, 0.2, 'bunch #8f1f33', 'sweet bing', 'pits', 8, 1],
  ['09176', 'Mango', 'fruit', 60, 0.82, 14.98, 0.38, 'half #e8973a #ffc248 #e6b04a', '', 'peel and pit', 29, 0],
  ['09266', 'Pineapple', 'fruit', 50, 0.54, 13.12, 0.12, 'wedge #a8792d #ffd95a', '', 'rind', 49, 0],
  ['09326', 'Watermelon', 'fruit', 30, 0.61, 7.55, 0.15, 'wedge #3f8f46 #f0525a', 'melon', 'rind', 48, 0],
  ['09181', 'Cantaloupe', 'fruit', 34, 0.84, 8.16, 0.19, 'wedge #b9a873 #ffa862', 'melon', 'rind', 49, 0],
  ['09184', 'Honeydew', 'fruit', 36, 0.54, 9.09, 0.14, 'wedge #cfd9a0 #cfe8a0', 'melon', 'rind', 54, 0],
  ['09236', 'Peach', 'fruit', 39, 0.91, 9.54, 0.25, 'half #e8804a #ffc77a #9a5a3a', '', 'pit', 4, 1],
  ['09191', 'Nectarine', 'fruit', 44, 1.06, 10.55, 0.32, 'half #d8573a #ffcf80 #8d4b34', '', 'pit', 9, 1],
  ['09279', 'Plum', 'fruit', 46, 0.7, 11.42, 0.28, 'round #6b2f5e', '', 'pit', 6, 1],
  ['09021', 'Apricot', 'fruit', 48, 1.4, 11.12, 0.39, 'round #f0a34a', '', 'pit', 7, 1],
  ['09252', 'Pear', 'fruit', 57, 0.36, 15.23, 0.14, 'round #b9c34e', 'bartlett bosc anjou', 'core', 10, 1],
  ['09340', 'Asian pear', 'fruit', 42, 0.5, 10.65, 0.23, 'round #d3b063', '', 'core', 9, 1],
  ['09148', 'Kiwi', 'fruit', 61, 1.14, 14.66, 0.52, 'kiwi #7d6136 #9cc64a', 'kiwifruit', 'peel', 24, 1],
  ['09520', 'Golden kiwi', 'fruit', 63, 1.02, 15.79, 0.28, 'kiwi #96773c #f0cf52', 'kiwifruit sungold', 'peel', 28, 1],
  ['09112', 'Grapefruit', 'fruit', 42, 0.77, 10.66, 0.14, 'cut #f2a65a #f27d78', 'pink red', 'peel', 49, 0],
  ['09226', 'Papaya', 'fruit', 43, 0.47, 10.82, 0.26, 'half #e0a63c #ff9550 #3a3230', '', 'peel and seeds', 38, 0],
  ['09286', 'Pomegranate seeds', 'fruit', 83, 1.67, 18.7, 1.17, 'bunch #b3203c', 'arils'],
  ['09231', 'Passion fruit', 'fruit', 97, 2.2, 23.38, 0.7, 'half #6d3a5e #e9b93a #3a3226', 'granadilla', 'shell', 48, 1],
  ['09139', 'Guava', 'fruit', 68, 2.55, 14.32, 0.95, 'half #a9c25a #f58f8c #f3c6a8', '', 'peel', 22, 0],
  ['09164', 'Lychee', 'fruit', 66, 0.83, 16.53, 0.44, 'bunch #d86a72', 'litchi', 'shell and seed', 40, 1],
  ['09060', 'Starfruit', 'fruit', 31, 1.04, 6.73, 0.33, 'round #e6d24a', 'carambola'],
  ['09144', 'Jackfruit', 'fruit', 95, 1.72, 23.25, 0.64, 'bunch #e9bf4a', ''],
  ['09263', 'Persimmon', 'fruit', 70, 0.58, 18.59, 0.19, 'round #ee7d2a', 'fuyu', 'peel', 16, 1],
  ['09089', 'Figs', 'fruit', 74, 0.75, 19.18, 0.3, 'half #5d3a5a #d9727a #f0d9b0', 'fresh'],
  ['09277', 'Plantain', 'fruit', 122, 1.3, 31.89, 0.37, 'long #8fa84a', 'raw', 'peel', 35, 1],
  ['09078', 'Cranberries', 'fruit', 46, 0.46, 11.97, 0.13, 'bunch #b8283a', 'berry'],
  ['09150', 'Lemon', 'fruit', 29, 1.1, 9.32, 0.3, 'cut #f0d23c #fff08a', '', 'peel', 47, 1],
  ['09159', 'Lime', 'fruit', 30, 0.7, 10.54, 0.2, 'cut #6fae3e #c8e58a', '', 'peel', 16, 1],
  ['12104', 'Coconut', 'fruit', 354, 3.33, 15.23, 33.49, 'half #6a4a34 #f7f3ea', 'fresh meat'],
  ['09421', 'Dates, medjool', 'fruit', 277, 1.81, 74.97, 0.15, 'bunch #7a4526', 'dried', 'pits', 8, 1],
  ['09298', 'Raisins', 'fruit', 299, 3.07, 79.18, 0.46, 'bunch #5a3440', 'dried grapes'],
  ['09079', 'Dried cranberries', 'fruit', 308, 0.17, 82.8, 1.09, 'bunch #8f2436', 'craisins sweetened'],
  ['09032', 'Dried apricots', 'fruit', 241, 3.39, 62.64, 0.51, 'bunch #e08a34', ''],
  ['09178', 'Dried mango', 'fruit', 319, 2.45, 78.58, 1.18, 'bunch #e6a03a', 'sweetened'],
  ['09291', 'Prunes', 'fruit', 240, 2.18, 63.88, 0.38, 'bunch #3f2a3a', 'dried plums pitted'],
  ['09019', 'Applesauce, unsweetened', 'fruit', 42, 0.17, 11.27, 0.1, 'pool #e6c98a', ''],
  ['05062', 'Chicken breast, raw', 'protein', 120, 22.5, 0, 2.62, 'slab #f0b8a4', ''],
  ['05064', 'Chicken breast, cooked', 'protein', 165, 31.02, 0, 3.57, 'slab #dba468', 'roasted grilled'],
  ['05096', 'Chicken thigh, raw', 'protein', 121, 19.66, 0, 4.12, 'slab #e59c8c', ''],
  ['05098', 'Chicken thigh, cooked', 'protein', 179, 24.76, 0, 8.15, 'slab #b97a48', 'roasted'],
  ['05665', 'Ground turkey 93%, raw', 'protein', 150, 18.73, 0, 8.34, 'grain #eab0a0', 'lean 93/7'],
  ['05666', 'Ground turkey 93%, cooked', 'protein', 213, 27.1, 0, 11.6, 'grain #c08f68', 'lean 93/7'],
  ['23472', 'Ground beef 93%, raw', 'protein', 152, 20.85, 0, 7, 'grain #c9544e', 'lean 93/7 hamburger'],
  ['23476', 'Ground beef 93%, cooked', 'protein', 209, 28.88, 0, 9.51, 'grain #7d5238', 'lean 93/7 hamburger'],
  ['23572', 'Ground beef 80%, raw', 'protein', 254, 17.17, 0, 20, 'grain #d56a60', '80/20 hamburger'],
  ['23575', 'Ground beef 80%, cooked', 'protein', 272, 27, 0, 17.36, 'grain #8a5a3c', '80/20 hamburger'],
  ['23261', 'Sirloin steak, raw', 'protein', 128, 23.04, 0, 3.98, 'slab #b8433f', 'beef'],
  ['23256', 'Sirloin steak, cooked', 'protein', 171, 30.58, 0, 5.37, 'slab #7a4632', 'beef'],
  ['10060', 'Pork tenderloin, raw', 'protein', 109, 20.95, 0, 2.17, 'slab #e39a90', ''],
  ['10061', 'Pork tenderloin, cooked', 'protein', 143, 26.17, 0, 3.51, 'slab #cf9a6c', 'roasted'],
  ['07046', 'Turkey breast, deli', 'protein', 109, 21.81, 3.51, 0.83, 'slab #e8c3a4', 'lunch meat sliced low salt'],
  ['15121', 'Tuna, light, in water', 'protein', 86, 19.44, 0, 0.96, 'grain #d9a58c', 'canned drained fish'],
  ['15126', 'Tuna, white, in water', 'protein', 128, 23.62, 0, 2.97, 'grain #ead0ba', 'canned drained albacore fish'],
  ['15236', 'Salmon, raw', 'protein', 208, 20.42, 0, 13.42, 'slab #f58a5e', 'atlantic fish'],
  ['15237', 'Salmon, cooked', 'protein', 206, 22.1, 0, 12.35, 'slab #e88f62', 'atlantic fish'],
  ['15261', 'Tilapia, raw', 'protein', 96, 20.08, 0, 1.7, 'slab #f1d9cc', 'white fish'],
  ['15262', 'Tilapia, cooked', 'protein', 128, 26.15, 0, 2.65, 'slab #ecd9b8', 'white fish'],
  ['15016', 'Cod, cooked', 'protein', 105, 22.83, 0, 0.86, 'slab #f2e8d6', 'white fish'],
  ['15149', 'Shrimp, raw', 'protein', 71, 13.61, 0.91, 1.01, 'bunch #c9bcb0', 'peeled prawns'],
  ['15151', 'Shrimp, cooked', 'protein', 119, 22.78, 1.52, 1.7, 'bunch #f49a7c', 'peeled prawns'],
  ['01123', 'Egg, raw', 'protein', 143, 12.56, 0.72, 9.51, 'egg', 'whole eggs', 'shell', 12, 1],
  ['01129', 'Egg, hard boiled', 'protein', 155, 12.58, 1.12, 10.61, 'egg', 'eggs', 'shell', 12, 0],
  ['01132', 'Eggs, scrambled', 'protein', 149, 9.99, 1.61, 10.98, 'grain #f5d061', ''],
  ['01124', 'Egg whites', 'protein', 52, 10.9, 0.73, 0.17, 'pool #f4efdc', 'liquid'],
  ['16159', 'Tofu, extra firm', 'protein', 83, 9.98, 1.18, 5.26, 'slab #f3ead2', ''],
  ['11212', 'Edamame, shelled', 'protein', 121, 11.91, 8.91, 5.2, 'bunch #8fbf4f', 'soybeans'],
  ['20044', 'White rice, dry', 'carbs', 365, 7.13, 79.95, 0.66, 'grain #f3efe4', 'jasmine basmati uncooked raw'],
  ['20045', 'White rice, cooked', 'carbs', 130, 2.69, 28.17, 0.28, 'grain #fbf8f0', 'jasmine basmati'],
  ['20036', 'Brown rice, dry', 'carbs', 367, 7.54, 76.25, 3.2, 'grain #c9a877', 'uncooked raw'],
  ['20037', 'Brown rice, cooked', 'carbs', 123, 2.74, 25.58, 0.97, 'grain #d8bd90', ''],
  ['08120', 'Oats, dry', 'carbs', 379, 13.15, 67.7, 6.52, 'grain #dcc196', 'oatmeal rolled quick'],
  ['08100', 'Cream of rice, dry', 'carbs', 370, 6.3, 82.4, 0.5, 'grain #f6f0e0', 'cereal'],
  ['11507', 'Sweet potato, raw', 'carbs', 86, 1.57, 20.12, 0.05, 'half #b5623c #f29a4e', ''],
  ['11508', 'Sweet potato, baked, no skin', 'carbs', 90, 2.01, 20.71, 0.15, 'half #b5623c #ee8b3c', 'cooked'],
  ['11352', 'Potato, raw', 'carbs', 77, 2.05, 17.49, 0.09, 'tuber #c9a469', 'white russet with skin'],
  ['11674', 'Potato, baked, with skin', 'carbs', 93, 2.5, 21.15, 0.13, 'tuber #b07f47', 'cooked russet'],
  ['20120', 'Pasta, dry', 'carbs', 371, 13.04, 74.67, 1.51, 'grain #f0d48a', 'spaghetti noodles macaroni uncooked'],
  ['20121', 'Pasta, cooked', 'carbs', 158, 5.8, 30.86, 0.93, 'grain #f7e3ac', 'spaghetti noodles macaroni'],
  ['20137', 'Quinoa, cooked', 'carbs', 120, 4.4, 21.3, 1.92, 'grain #dcc9a0', ''],
  ['18069', 'White bread', 'carbs', 266, 8.85, 49.42, 3.33, 'slab #f3e2c2', 'toast slice'],
  ['18075', 'Whole wheat bread', 'carbs', 252, 12.45, 42.71, 3.5, 'slab #c79a66', 'toast slice'],
  ['18001', 'Bagel, plain', 'carbs', 264, 10.56, 52.38, 1.32, 'slab #d9a964', ''],
  ['18970', 'Flour tortilla', 'carbs', 297, 8.01, 49.27, 7.58, 'slab #f1e0ba', 'wrap'],
  ['18363', 'Corn tortilla', 'carbs', 218, 5.7, 44.64, 2.85, 'slab #ecc873', ''],
  ['19051', 'Rice cakes, plain', 'carbs', 387, 8.2, 81.5, 2.8, 'slab #eadcbc', 'brown rice'],
  ['16015', 'Black beans, cooked', 'carbs', 132, 8.86, 23.71, 0.54, 'bunch #3a3038', 'boiled drained'],
  ['16057', 'Chickpeas, cooked', 'carbs', 164, 8.86, 27.42, 2.59, 'bunch #e3c27c', 'garbanzo boiled drained'],
  ['16070', 'Lentils, cooked', 'carbs', 116, 9.02, 20.13, 0.38, 'grain #a98352', 'boiled'],
  ['11168', 'Corn, cooked', 'carbs', 96, 3.41, 20.98, 1.5, 'bunch #f5cd45', 'sweet kernels off the cob'],
  ['19296', 'Honey', 'carbs', 304, 0.3, 82.4, 0, 'pool #eaa52e', 'syrup sweetener'],
  ['19353', 'Maple syrup', 'carbs', 260, 0.04, 67.04, 0.06, 'pool #a9622a', 'sweetener'],
  ['19297', 'Jam', 'carbs', 278, 0.37, 68.86, 0.07, 'pool #a82c48', 'jelly preserves'],
  ['11090', 'Broccoli, raw', 'veg', 34, 2.82, 6.64, 0.37, 'floret #4f9a45', ''],
  ['11091', 'Broccoli, cooked', 'veg', 35, 2.38, 7.18, 0.41, 'floret #3f8638', 'steamed boiled'],
  ['11457', 'Spinach, raw', 'veg', 23, 2.86, 3.63, 0.39, 'leaf #3f8f3d', ''],
  ['11458', 'Spinach, cooked', 'veg', 23, 2.97, 3.75, 0.26, 'leaf #2f6d35', ''],
  ['11053', 'Green beans, cooked', 'veg', 35, 1.89, 7.88, 0.28, 'sticks #5fa445', 'boiled'],
  ['11124', 'Carrots, raw', 'veg', 41, 0.93, 9.58, 0.24, 'sticks #f08a35', 'baby'],
  ['11125', 'Carrots, cooked', 'veg', 35, 0.76, 8.22, 0.18, 'sticks #ea7c28', 'boiled'],
  ['11205', 'Cucumber', 'veg', 15, 0.65, 3.63, 0.11, 'cut #4d8f42 #d9edb5', ''],
  ['11529', 'Tomato', 'veg', 18, 0.88, 3.89, 0.2, 'round #dd3f32', ''],
  ['11821', 'Red bell pepper', 'veg', 26, 1, 6, 0.3, 'round #d3322f', ''],
  ['11333', 'Green bell pepper', 'veg', 20, 0.86, 4.64, 0.17, 'round #4a9440', ''],
  ['11282', 'Onion', 'veg', 40, 1.1, 9.34, 0.1, 'onion #dfae62', 'yellow white red'],
  ['11260', 'Mushrooms, raw', 'veg', 22, 3.09, 3.26, 0.34, 'bunch #e6d8c4', 'white button'],
  ['11012', 'Asparagus, cooked', 'veg', 22, 2.4, 4.11, 0.22, 'sticks #6fa04a', 'boiled'],
  ['11135', 'Cauliflower, raw', 'veg', 25, 1.92, 4.97, 0.28, 'floret #f0e9d2', ''],
  ['11477', 'Zucchini, raw', 'veg', 17, 1.21, 3.11, 0.32, 'sticks #5d9440', 'squash courgette'],
  ['11251', 'Romaine lettuce', 'veg', 17, 1.23, 3.29, 0.3, 'leaf #7fb84f', 'salad'],
  ['11313', 'Green peas, cooked', 'veg', 78, 5.15, 14.26, 0.27, 'bunch #7fb648', 'frozen'],
  ['11109', 'Cabbage, raw', 'veg', 25, 1.28, 5.8, 0.1, 'leaf #b9d88f', ''],
  ['01287', 'Greek yogurt, low-fat', 'dairy', 73, 9.95, 3.94, 1.92, 'pool #faf6ec', 'plain'],
  ['01256', 'Greek yogurt, nonfat', 'dairy', 59, 10.19, 3.6, 0.39, 'pool #fbf9f3', 'plain fat free'],
  ['01293', 'Greek yogurt, whole milk', 'dairy', 97, 9, 3.98, 5, 'pool #f8f0dc', 'plain full fat'],
  ['01085', 'Milk, skim', 'dairy', 34, 3.37, 4.96, 0.08, 'pool #f7f8fa', 'nonfat fat free'],
  ['01082', 'Milk, 1%', 'dairy', 42, 3.37, 4.99, 0.97, 'pool #f8f7f3', 'lowfat'],
  ['01079', 'Milk, 2%', 'dairy', 50, 3.3, 4.8, 1.98, 'pool #f9f6ee', 'reduced fat'],
  ['01077', 'Milk, whole', 'dairy', 61, 3.15, 4.8, 3.25, 'pool #faf4e6', 'vitamin d'],
  ['01015', 'Cottage cheese, 2%', 'dairy', 81, 10.45, 4.76, 2.27, 'grain #fbf6ea', 'lowfat'],
  ['01009', 'Cheddar cheese', 'dairy', 403, 22.9, 3.4, 33.3, 'slab #f0a83a', ''],
  ['01028', 'Mozzarella, part skim', 'dairy', 254, 24.26, 2.77, 15.92, 'slab #f8f1de', 'cheese'],
  ['09037', 'Avocado', 'fats', 160, 2, 8.53, 14.66, 'half #45592f #c9d977 #7d5231', 'fruit guacamole', 'peel and pit', 26, 0],
  ['16098', 'Peanut butter', 'fats', 598, 22.21, 22.31, 51.36, 'pool #bd8448', 'smooth'],
  ['12195', 'Almond butter', 'fats', 614, 20.96, 18.82, 55.5, 'pool #9f7048', ''],
  ['12061', 'Almonds', 'fats', 579, 21.15, 21.55, 49.93, 'bunch #a8693c', 'nuts'],
  ['16087', 'Peanuts', 'fats', 567, 25.8, 16.13, 49.24, 'bunch #cf9a5c', 'nuts'],
  ['12155', 'Walnuts', 'fats', 654, 15.23, 13.71, 65.21, 'bunch #a97f52', 'nuts'],
  ['12087', 'Cashews', 'fats', 553, 18.22, 30.19, 43.85, 'bunch #e6cb9c', 'nuts'],
  ['12142', 'Pecans', 'fats', 691, 9.17, 13.86, 71.97, 'bunch #84502f', 'nuts'],
  ['12151', 'Pistachios, shelled', 'fats', 560, 20.16, 27.17, 45.32, 'bunch #a5b45c', 'nuts'],
  ['12006', 'Chia seeds', 'fats', 486, 16.54, 42.12, 30.74, 'grain #6a6260', ''],
  ['04053', 'Olive oil', 'fats', 884, 0, 0, 100, 'pool #c9b23a', 'cooking'],
  ['01001', 'Butter', 'fats', 717, 0.85, 0.06, 81.11, 'slab #f7dd7a', 'salted'],
  ['16158', 'Hummus', 'fats', 237, 7.8, 15, 17.8, 'pool #dfc48c', ''],
  ['19904', 'Dark chocolate, 70 to 85%', 'fats', 598, 7.79, 45.9, 42.63, 'slab #4a2c22', ''],
];

export const GROUPS = {
  fruit: 'Fruit',
  protein: 'Protein',
  carbs: 'Carbs',
  veg: 'Veggies',
  dairy: 'Dairy',
  fats: 'Fats',
};
const KEYS = ['id', 'name', 'group', 'kcal', 'p', 'c', 'f', 'art', 'also', 'part', 'waste', 'whole'];
export const foods = FOODS.map(row => Object.fromEntries(row.map((v, i) => [KEYS[i], v])));
const byId = new Map(foods.map(x => [x.id, x]));
export const foodOf = m => (m?.w ? byId.get(m.w.id) : undefined);

/* ---- finding one ---- */
const words = x => (x.name + ' ' + x.also + ' ' + GROUPS[x.group]).toLowerCase().split(/[^a-z0-9%]+/);
const index = foods.map(x => [x, words(x)]);
const short = t => (t.length > 3 ? t.replace(/(ies|es|s|y)$/, '') : t);
export const search = q => {
  const typed = q
    .toLowerCase()
    .split(/[^a-z0-9%]+/)
    .filter(Boolean);
  if (!typed.length) return [];
  const hits = t => index.filter(([, w]) => t.every(k => w.some(y => y.startsWith(k))));
  const found = hits(typed);
  /* the name itself first, then the other words it goes by */
  const near = ([x]) => (x.name.toLowerCase().startsWith(typed[0]) ? 0 : 1);
  return (found.length ? found : hits(typed.map(short))).sort((a, b) => near(a) - near(b)).map(([x]) => x);
};

/* ---- weighing it: w is {id, n: the number on the scale, u: 'oz' | 'g', whole: weighed with the peel on} ---- */
const OZ = 28.3495;
export const MOST = { oz: 176, g: 5000 };
export const eats = w => {
  const x = byId.get(w.id);
  return w.n * (w.u === 'oz' ? OZ : 1) * (x.waste && w.whole ? 1 - x.waste / 100 : 1);
};
export const portion = w => {
  const x = byId.get(w.id),
    q = eats(w) / 100;
  return Object.fromEntries(['kcal', 'p', 'c', 'f'].map(k => [k, w.n ? Math.round(x[k] * q) : null]));
};
/* "with the peel" and "peeled", for whatever this food leaves behind */
export const sides = x =>
  !x.waste
    ? null
    : x.part === 'rind'
      ? ['With the rind', 'Cut up']
      : x.part === 'peel'
        ? ['With the peel', 'Peeled']
        : x.part === 'shell'
          ? ['In the shell', 'No shell']
          : ['With the ' + x.part, 'No ' + x.part.replace(' and ', ' or ')];
export const amount = w => {
  const s = sides(byId.get(w.id));
  return `${w.n} ${w.u}${s ? ' ' + s[w.whole ? 0 : 1].toLowerCase() : ''}`;
};
