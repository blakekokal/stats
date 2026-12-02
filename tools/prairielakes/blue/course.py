# Prairie Lakes Golf Course – Blue: what build_from_book.py needs besides the yardage book
# (the owner's Shot Pattern book, printed four pages to a sheet). Run from tools/:
#   python3 build_from_book.py prairielakes/blue prairielakes/blue/yardage-book.pdf prairielakes/m19.png ../data/prairielakes-blue.json
ID = 'prairielakes-blue'
NAME = 'Prairie Lakes Golf Course – Blue'
LOCATION = 'Grand Prairie, TX'
# a point on each green in the imagery
GREENS = {1: [32.697568, -96.979663], 2: [32.698003, -96.976278], 3: [32.697182, -96.97877], 4: [32.696185, -96.977766], 5: [32.694934, -96.983439], 6: [32.694215, -96.984551], 7: [32.695681, -96.982639], 8: [32.695825, -96.978409], 9: [32.696967, -96.983161]}
# Yardages from the club's card (prairielakesgolf.com/course/scorecard: Blue, White, Red, Green; no
# Black). Ratings from GolfPass, each nine's solved from the three pairs (see ../build.py); none for Green.
TEES = [
 {"name": "Blue", "rating": 36.1, "slope": 126, "yards": [400, 445, 365, 190, 555, 160, 295, 520, 430]},
 {"name": "White", "rating": 35.1, "slope": 123, "yards": [360, 390, 350, 170, 530, 140, 280, 495, 410]},
 {"name": "Red", "rating": 32.2, "slope": 109, "yards": [285, 285, 270, 95, 450, 120, 240, 450, 330]},
 {"name": "Green", "rating": None, "slope": None, "yards": [160, 160, 125, 70, 190, 60, 185, 220, 175]},
]
PAR = [4, 4, 4, 3, 5, 3, 4, 5, 4]
HCP = [15, 11, 7, 13, 1, 17, 9, 5, 3]
WATER_ON_DARK = True  # the book's lake shapes run past its pages
