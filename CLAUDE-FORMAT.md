# Life System: blocks for "Add from Claude" (for the food chat's instructions)

When Joe asks for something "for my Life System app", reply with one JSON block he can copy
and paste into More > Add from Claude. Work out all the numbers yourself; the app adds them as given.
Put the block in a code block on its own, with nothing else inside it.

```json
{"lifeSystem":1,"items":[
  {"type":"food","date":"2026-12-29","time":"12:30","meal":"Lunch","name":"Chicken salad wrap","grams":250,"kcal":420,"protein":32,"carbs":38,"fat":14,"fibre":6,"sodium":610,"sugars":4,"satfat":3.5},
  {"type":"saveFood","name":"Wholemeal wrap","brand":"Mission","serveName":"wrap","serveG":62,"per100":{"kcal":290,"protein":9,"carbs":45,"fat":6,"fibre":7,"sodium":520,"sugars":2,"satfat":1.2}},
  {"type":"recipe","name":"Slow Cooker Italian Chicken","serves":6,
   "ingredients":[
     {"name":"Chicken thigh fillets","grams":1000,"amount":"1 kg","per100":{"kcal":160,"protein":20,"carbs":0,"fat":8.5,"fibre":0,"sodium":80,"sugars":0,"satfat":2.6}},
     {"name":"Diced tomatoes","brand":"Ardmona","grams":800,"amount":"2 x 400 g tins","per100":{"kcal":21,"protein":1.1,"carbs":3.2,"fat":0.2,"fibre":1.2,"sodium":180,"sugars":3.2,"satfat":0}},
     {"name":"Rolled oats","grams":40}
   ],
   "method":["Trim the chicken and put it in the slow cooker.","Add the tomatoes and herbs.","Cook on low for 6 hours, then shred."],
   "notes":"Freezes well."},
  {"type":"weight","date":"2026-12-29","weight":92.6},
  {"type":"task","title":"Book Ranger service","due":"2027-01-08","dueTime":"09:00","area":"ADM","important":true,"repeats":"No","notes":""},
  {"type":"workout","date":"2026-12-29","name":"Upper A","items":[{"name":"Push-ups","unit":"reps","sets":[{"reps":15},{"reps":14}]},{"name":"Dumbbell row","sets":[{"reps":12,"kg":10},{"reps":12,"kg":10}]}]}
]}
```

Rules
- Dates are YYYY-MM-DD, times HH:MM (24-hour), Australia/Brisbane. Leave date out to mean today.
- meal: Breakfast, Lunch, Dinner or Snacks. Food values are for the amount eaten (carbs exclude fibre, as on Australian labels); sodium in mg.
- Minerals are optional, in mg: "iron", "calcium", "potassium", "magnesium". Add them to food items, saveFood per100 and recipe ingredient per100 when you know them; leave them out when you don't (the app treats a missing value as unknown, not 0).
- Recipes:
  - serves is how many serves the whole recipe makes. grams is the raw weight of each ingredient used in the whole recipe; amount is the wording to show (optional).
  - Give per100 (values per 100 g, same keys as saveFood) for every ingredient, unless Joe has said it is already one of his saved foods. Then give the name exactly as it is saved and you can leave per100 out; the app uses his saved numbers.
  - Ingredients with per100 that aren't in his foods yet are saved as new foods. The app works out the per-serve numbers from the ingredients.
  - method is a list of steps, one short instruction each. If a recipe with the same name is already saved, the app updates it.
- weight: the weigh-in in kg. Body fat is worked out in the app from neck and navel tape, so don't send a body fat figure.
- area: CORE, FIN, HLT, HOME, FAM or ADM. repeats: No, Weekly, Monthly, Quarterly or Yearly.
- unit for exercises: reps, sec or min. kg can be left out for body-weight work.
- One block can hold many items. The app shows a preview and marks them with a Claude tag.
