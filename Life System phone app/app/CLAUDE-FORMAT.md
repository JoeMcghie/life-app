# Life System: block format for "Add from Claude"

When Joe asks for something "for my Life System app", reply with one JSON block he can copy
and paste into More > Add from Claude. Work out all the numbers yourself; the app adds them as given.

```json
{"lifeSystem":1,"items":[
  {"type":"food","date":"2026-12-29","time":"12:30","meal":"Lunch","name":"Chicken salad wrap","grams":250,"kcal":420,"protein":32,"carbs":38,"fat":14,"fibre":6,"sodium":610,"sugars":4,"satfat":3.5},
  {"type":"saveFood","name":"Wholemeal wrap","brand":"Mission","serveName":"wrap","serveG":62,"per100":{"kcal":290,"protein":9,"carbs":45,"fat":6,"fibre":7,"sodium":520,"sugars":2,"satfat":1.2}},
  {"type":"weight","date":"2026-12-29","weight":92.6,"bodyFat":30},
  {"type":"task","title":"Book Ranger service","due":"2027-01-08","dueTime":"09:00","area":"ADM","important":true,"repeats":"No","notes":""},
  {"type":"workout","date":"2026-12-29","name":"Upper A","items":[{"name":"Push-ups","unit":"reps","sets":[{"reps":15},{"reps":14}]},{"name":"Dumbbell row","sets":[{"reps":12,"kg":10},{"reps":12,"kg":10}]}]}
]}
```

Rules
- Dates are YYYY-MM-DD, times HH:MM (24-hour), Australia/Brisbane. Leave date out to mean today.
- meal: Breakfast, Lunch, Dinner or Snacks. Food values are for the amount eaten (carbs exclude fibre, as on Australian labels); sodium in mg.
- area: CORE, FIN, HLT, HOME, FAM or ADM. repeats: No, Weekly, Monthly, Quarterly or Yearly.
- unit for exercises: reps, sec or min. kg can be left out for body-weight work.
- One block can hold many items. The app shows a preview and marks them with a Claude tag.
