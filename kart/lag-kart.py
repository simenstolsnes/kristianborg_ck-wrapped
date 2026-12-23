"""Lager visning/kart.json: kystlinjer for Europa og områdene heatmapet kan zoome til, og visning/jord.json til jordkloden.

Trenger bare kjøres når områdene endres: python kart/lag-kart.py
Kystlinjer: Natural Earth (fri bruk), 1:50 mill. for Europa og 1:10 mill. for områdene. Ingen Strava-data brukes.
"""
import glob, json, math, os
import cartopy, geopandas as gpd
from shapely.geometry import box
from shapely.ops import unary_union

# id, navn, bredde, lengde, minste bredde i km, steder. Turer hører til nærmeste område de starter i.
OMR = [
    ('bergen', 'Bergen', 60.36, 5.38, 62, [('Bergen', 60.392, 5.324), ('Arna', 60.42, 5.467), ('Nesttun', 60.319, 5.353), ('Osøyro', 60.187, 5.47), ('Knarvik', 60.546, 5.283), ('Dale', 60.587, 5.818), ('Norheimsund', 60.371, 6.146)]),
    ('oslo', 'Oslo', 59.92, 10.72, 70, [('Oslo', 59.913, 10.74), ('Asker', 59.835, 10.435), ('Lillestrøm', 59.956, 11.05), ('Drammen', 59.744, 10.204), ('Hønefoss', 60.168, 10.257), ('Jessheim', 60.142, 11.175), ('Moss', 59.434, 10.658)]),
    ('kristiansand', 'Kristiansand', 58.17, 7.95, 66, [('Kristiansand', 58.146, 7.995), ('Vennesla', 58.27, 7.97), ('Mandal', 58.029, 7.455), ('Lillesand', 58.249, 8.378), ('Evje', 58.587, 7.8)]),
    ('mallorca', 'Mallorca', 39.67, 2.98, 120, [('Palma', 39.57, 2.65), ('Sóller', 39.767, 2.715), ('Pollença', 39.877, 3.016), ('Manacor', 39.57, 3.21)]),
    ('stavanger', 'Stavanger', 58.85, 5.75, 70, [('Stavanger', 58.97, 5.733), ('Sandnes', 58.852, 5.735), ('Bryne', 58.735, 5.648), ('Egersund', 58.451, 6.0), ('Jørpeland', 59.022, 6.04)]),
    ('trondheim', 'Trondheim', 63.38, 10.45, 70, [('Trondheim', 63.43, 10.395), ('Melhus', 63.285, 10.28), ('Stjørdal', 63.469, 10.918)]),
    ('voss', 'Voss', 60.63, 6.42, 60, [('Voss', 60.629, 6.415), ('Granvin', 60.526, 6.72)]),
    ('hardanger', 'Hardanger', 60.2, 6.3, 80, [('Odda', 60.069, 6.546), ('Norheimsund', 60.371, 6.146), ('Rosendal', 59.986, 6.012)]),
    ('lillehammer', 'Lillehammer', 61.0, 10.65, 90, [('Lillehammer', 61.115, 10.466), ('Hamar', 60.795, 11.068), ('Gjøvik', 60.796, 10.691)]),
    ('vestfold', 'Vestfold', 59.2, 10.25, 60, [('Tønsberg', 59.267, 10.408), ('Sandefjord', 59.131, 10.217), ('Larvik', 59.053, 10.035)]),
    ('kobenhavn', 'København', 55.72, 12.4, 80, [('København', 55.676, 12.568), ('Roskilde', 55.642, 12.08)]),
    ('girona', 'Girona', 41.98, 2.85, 90, [('Girona', 41.979, 2.821), ('Banyoles', 42.119, 2.766)]),
    ('costablanca', 'Costa Blanca', 38.6, -.1, 100, [('Calpe', 38.645, .045), ('Alicante', 38.345, -.481), ('Dénia', 38.84, .106)]),
    ('malaga', 'Málaga', 36.72, -4.6, 110, [('Málaga', 36.721, -4.421), ('Ronda', 36.742, -5.166)]),
    ('grancanaria', 'Gran Canaria', 27.95, -15.6, 80, [('Las Palmas', 28.124, -15.43), ('Maspalomas', 27.76, -15.586)]),
    ('tenerife', 'Tenerife', 28.28, -16.55, 100, [('Santa Cruz', 28.464, -16.252), ('Los Cristianos', 28.052, -16.716)]),
    ('lanzarote', 'Lanzarote', 29.05, -13.63, 80, [('Arrecife', 28.963, -13.548)]),
    ('rivieraen', 'Rivieraen', 43.75, 7.2, 90, [('Nice', 43.71, 7.262), ('Cannes', 43.552, 7.017)]),
    ('gardasjoen', 'Gardasjøen', 45.7, 10.75, 90, [('Riva', 45.885, 10.841), ('Garda', 45.576, 10.706)]),
    ('dolomittene', 'Dolomittene', 46.52, 11.85, 90, [('Cortina', 46.54, 12.136), ('Bolzano', 46.498, 11.355)]),
    ('alpene', "Alpe d'Huez", 45.12, 6.05, 100, [('Grenoble', 45.188, 5.724), ("Bourg-d'Oisans", 45.055, 6.03)]),
    ('toscana', 'Toscana', 43.5, 11.3, 110, [('Firenze', 43.77, 11.256), ('Siena', 43.318, 11.331)]),
]
def ringer(g, d, minst):
    return [[round(v, d) for xy in q.coords[:-1] for v in xy] for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and p.area >= minst for q in [p.exterior, *p.interiors]]

def land(skala, boks):
    fil = glob.glob(f"{cartopy.config['data_dir']}/**/ne_{skala}_land.shp", recursive=True)[0]
    return unary_union([g.buffer(0).intersection(boks) for g in gpd.read_file(fil, bbox=boks.bounds).geometry])

ut = []
for id, navn, la, lo, km, steder in OMR:
    kx, ky = 111.32 * math.cos(math.radians(la)), 110.9
    b = [lo - km * 2.6 / kx, la - km * 1.7 / ky, lo + km * 2.6 / kx, la + km * 1.7 / ky] # Rom for at utsnittet utvides.
    r = ringer(land('10m', box(*b)), 4, 1e-6)
    assert r, f'{navn} mangler land'
    ut.append(dict(id=id, navn=navn, lat=la, lon=lo, km=km, steder=steder, boks=[round(v, 3) for v in b], land=r))
europa = ringer(land('50m', box(-50, 24, 65, 73)).simplify(.02), 2, .003)
sti = os.path.join(os.path.dirname(__file__), '..', 'visning', 'kart.json')
with open(sti, 'w', encoding='utf-8', newline='\n') as f: json.dump(dict(europa=europa, omraader=ut), f, separators=(',', ':'), ensure_ascii=False)
jord = ringer(land('50m', box(-180, -90, 180, 90)).simplify(.25), 1, .6)
with open(os.path.join(os.path.dirname(sti), 'jord.json'), 'w', encoding='utf-8', newline='\n') as f: json.dump(jord, f, separators=(',', ':'))
print(len(jord), 'landområder på kloden')
print(len(ut), 'kart,', os.path.getsize(sti) // 1024, 'kB')
