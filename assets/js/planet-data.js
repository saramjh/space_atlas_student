// Single source of truth for planetary facts used by the 3D scene, the scale
// lab, and the quiz. Update numbers here — nothing else needs to change.
// Source: NASA Science, "Planet Sizes and Locations in Our Solar System"
// https://science.nasa.gov/solar-system/planet-sizes-and-locations-in-our-solar-system/

// Gravity is NASA Earth-relative effective equatorial acceleration.
// For gas and ice giants, this is at an atmospheric reference level, NOT a solid surface.
// A nonrotating GM/R² model differs: https://nssdc.gsfc.nasa.gov/planetary/factsheet/planet_table_ratio.html
// The illustrative orbit radii keep the oversized Jupiter and Saturn rings
// from colliding with neighboring tracks; they are not real AU spacing.
// tempC: average temperature in Celsius (NASA "by the numbers" pages)
// periodDays: approximate sidereal orbital period in Earth days, rounded for teaching.
// JPL Solar System Dynamics: https://ssd.jpl.nasa.gov/planets/phys_par.html
export const PLANETS = [
  {name:'Mercury',diameter:'4,879 km',distance:'58 million km',au:'0.39 AU',r:0.52,orbit:7.5,color:0x8c8780,speed:.011,desc:'The smallest planet and the closest to the Sun.',gravity:0.38,tempC:167,periodDays:88},
  {name:'Venus',diameter:'12,104 km',distance:'108 million km',au:'0.72 AU',r:0.9,orbit:10.7,color:0xc8a476,speed:.008,desc:'Nearly Earth-sized, with a thick carbon-dioxide atmosphere.',gravity:0.91,tempC:464,periodDays:225},
  {name:'Earth',diameter:'12,756 km',distance:'149.7 million km',au:'1.00 AU',r:0.95,orbit:14,color:0x477e9d,speed:.0065,desc:'Our reference point for comparing the other planets.',gravity:1.00,tempC:15,periodDays:365.25},
  {name:'Mars',diameter:'6,792 km',distance:'227.9 million km',au:'1.52 AU',r:0.67,orbit:17.5,color:0xa6533d,speed:.0052,desc:'A cold rocky world with a thin atmosphere and two small moons.',gravity:0.38,tempC:-65,periodDays:687},
  {name:'Jupiter',diameter:'142,984 km',distance:'778 million km',au:'5.20 AU',r:3.65,orbit:24,color:0xc9a681,speed:.0028,desc:'The largest planet, a gas giant more than 11 Earth diameters wide.',gravity:2.36,tempC:-110,periodDays:4333},
  {name:'Saturn',diameter:'120,536 km',distance:'1.4 billion km',au:'9.58 AU',r:3.1,orbit:35,color:0xc9b88d,speed:.0021,desc:'A gas giant surrounded by a broad system of icy rings.',gravity:0.92,tempC:-140,periodDays:10756},
  {name:'Uranus',diameter:'51,118 km',distance:'2.9 billion km',au:'19.2 AU',r:1.8,orbit:44,color:0x74b8bd,speed:.0015,desc:'An ice giant that rotates on its side relative to most planets.',gravity:0.89,tempC:-195,periodDays:30687},
  {name:'Neptune',diameter:'49,528 km',distance:'4.5 billion km',au:'30.05 AU',r:1.72,orbit:50,color:0x4b72b9,speed:.0012,desc:'The most distant major planet, an ice giant with extremely fast winds.',gravity:1.12,tempC:-200,periodDays:60190}
];

// ratio uses NASA equatorial diameters. volumeEarths uses NASA mean-radius
// values cubed relative to Earth, which tracks actual planetary volume rather
// than cubing equatorial diameters (important for oblate gas giants).
export const SCALE_DATA = [
  {name:'Mercury', ratio:'0.38×', volumeEarths:0.0562, earths:'0.056 Earths', detail:'Diameter is 4,879 km. You could fit about 18 Mercurys inside Earth by volume.'},
  {name:'Venus', ratio:'0.95×', volumeEarths:0.8572, earths:'0.86 Earths', detail:'Diameter is 12,104 km. Nearly identical in size to Earth ("Earth\'s twin"), but with extreme greenhouse heat.'},
  {name:'Earth', ratio:'1.00×', volumeEarths:1, earths:'1.00 Earth (Baseline)', detail:'Diameter is 12,756 km. Our standard reference for planetary scale.'},
  {name:'Mars', ratio:'0.53×', volumeEarths:0.1507, earths:'0.15 Earths', detail:'Diameter is 6,792 km. Just over half the width of Earth; about 6.6 Mars volumes fit inside Earth.'},
  {name:'Jupiter', ratio:'11.21×', volumeEarths:1321.34, earths:'1,321 Earths', detail:'Diameter is 142,984 km. Over 11 Earths lined up end-to-end, and about 1,321 Earth volumes fit inside it.'},
  {name:'Saturn', ratio:'9.45×', volumeEarths:763.59, earths:'764 Earths', detail:'Diameter is 120,536 km (excluding rings). Rings span up to 282,000 km, yet are only tens of meters thick.'},
  {name:'Uranus', ratio:'4.01×', volumeEarths:63.09, earths:'63 Earths', detail:'Diameter is 51,118 km. An ice giant with about 63 Earth volumes.'},
  {name:'Neptune', ratio:'3.88×', volumeEarths:57.72, earths:'58 Earths', detail:'Diameter is 49,528 km. Slightly smaller in diameter than Uranus, with about 58 Earth volumes.'}
];

export const QUIZ_BANK = [
  {q:'If Earth were placed exactly <strong>1 meter</strong> from the Sun in a classroom model, how far away would <strong>Neptune</strong> be?',
   options:[{label:'About 3 meters'},{label:'About 10 meters'},{label:'About 30 meters (end of hallway)',correct:true},{label:'Over 100 meters'}],
   right:'At 1 AU = 1 meter, Neptune (30.05 AU) is about <strong>30 meters away</strong> — the entire length of a school hallway! On a compact overview, true-scale planets may be too small to see clearly unless you zoom in.',
   wrong:'Neptune is 30 times farther from the Sun than Earth is (30.05 AU). If Earth is at 1 meter, Neptune is <strong>30 meters away</strong>!'},
  {q:'About how many Earths could fit inside <strong>Jupiter</strong> by volume?',
   options:[{label:'About 11'},{label:'About 100'},{label:'About 1,300',correct:true},{label:'About 10,000'}],
   right:'Jupiter is about 11.2 Earth equatorial diameters across, and its NASA mean-radius-derived volume is roughly <strong>1,321 Earth volumes</strong>. A volume equivalent is not literal sphere packing.',
   wrong:'Jupiter contains about <strong>1,321 Earth volumes</strong> using its mean radius. Cubing 11.2 equatorial diameters is not the same calculation because gas giants are flattened at the poles.'},
  {q:'In this site’s compact illustrative solar-system overview, how are planet sizes and orbital distances represented?',
   options:[{label:'Actual size, actual spacing'},{label:'Oversized, actual spacing'},{label:'Oversized, compressed spacing',correct:true},{label:'Actual size, compressed spacing'}],
   right:'This overview <strong>enlarges planet markers and compresses orbital distances</strong> for readability. A model with one exact shared scale is also possible, especially with zoom or a large physical display.',
   wrong:'This overview enlarges planets and compresses distances; the separate true-scale model preserves their proportions.'}
];
