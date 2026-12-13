/**
 * Amenity -> Lucide icon. Works with amenity ids ("walk_in_closet"), labels
 * ("Walk-In Closet") and older icon names ("Armchair"), so the create screen,
 * cards and detail screens always show the same icon.
 */
import {
  AlarmSmoke, ArrowUpDown, Baby, Bath, BatteryCharging, BedDouble, BellRing, Blinds, Bus, Cable,
  Camera, Car, Cctv, ChefHat, Coffee, ConciergeBell, Container, CookingPot, Dices, DoorOpen,
  Droplets, Drumstick, Dumbbell, Fence, FireExtinguisher, Flame, Gamepad2, Gauge, GlassWater,
  Heater, Hospital, House, KeyRound, LampFloor, Laptop, LayoutGrid, Microwave, MonitorPlay,
  Package, ParkingSquare, PawPrint, PlugZap, Printer, Projector, Refrigerator, Route, Ruler, Router,
  SatelliteDish, School, Shirt, ShieldCheck, ShoppingBag, ShowerHead, Snowflake, Sofa, Speaker,
  SprayCan, Sun, Sunrise, ThermometerSun, Toilet, Trash2, TreePine, Trees, Truck, Tv,
  UserCheck, Users, Utensils, UtensilsCrossed, VolumeX, WashingMachine, Waves, Wifi, Zap,
} from "lucide-react-native";

// First match wins, so specific words come before general ones.
const RULES = [
  [/playstation|ps[45]|gaming|console|xbox|gamepad/, Gamepad2],
  [/board game|dices?\b/, Dices],
  [/projector/, Projector],
  [/sound ?system|speaker|home theat/, Speaker],
  [/netflix|streaming|monitorplay/, MonitorPlay],
  [/smart ?tv|\btv\b|television/, Tv],
  [/cable|satellite|dstv|gotv/, SatelliteDish],
  [/fib(er|re)|router|broadband/, Router],
  [/wi-?fi|internet/, Wifi],
  [/workspace|work desk|laptop|study/, Laptop],
  [/printer|scanner/, Printer],
  [/soundproof/, VolumeX],

  [/walk.?in|closet|wardrobe/, Shirt],
  [/iron(ing)?\b/, Shirt],
  [/balcony|terrace|patio/, DoorOpen],
  [/air ?con|\bac\b|snowflake/, Snowflake],
  [/heating|heater(?! water)/, Heater],
  [/water heater|hot water|shower/, ShowerHead],
  [/wash|laundry|dryer/, WashingMachine],
  [/dining/, Utensils],
  [/full kitchen|kitchen|cooking|cooker|stove|chefhat/, CookingPot],
  [/chef|cook service/, ChefHat],
  [/living room|lounge|sofa|furnished|armchair/, Sofa],
  [/fridge|refrigerator|freezer/, Refrigerator],
  [/microwave|oven/, Microwave],
  [/coffee|kettle/, Coffee],
  [/dishwasher|cutlery/, UtensilsCrossed],
  [/blackout|blind|curtain/, Blinds],
  [/lamp|lighting|pop ceiling/, LampFloor],
  [/bathtub|jacuzzi|hot tub|sauna|steam|ensuite|bathroom|bath\b/, Bath],
  [/toilet|guest wc|\bwc\b/, Toilet],
  [/bedroom|\bbed\b|king|queen/, BedDouble],
  [/boys? ?quarters|\bbq\b|servant|staff quarters|house\b/, House],
  [/store ?room|pantry|storage room/, Package],
  [/cleaning|housekeeping/, SprayCan],
  [/concierge|reception/, ConciergeBell],

  [/cctv|surveillance/, Cctv],
  [/camera/, Camera],
  [/gated|fence|perimeter/, Fence],
  [/24.?7|security|guard|shield/, ShieldCheck],
  [/electronic|smart lock|keyless|door lock|\block\b/, KeyRound],
  [/intercom|doorbell/, BellRing],
  [/fire extinguisher|first aid/, FireExtinguisher],
  [/smoke/, AlarmSmoke],

  [/ev charg|charging/, PlugZap],
  [/inverter|battery/, BatteryCharging],
  [/generator|electricity|power supply|\bzap\b/, Zap],
  [/prepaid|meter/, Gauge],
  [/solar/, Sun],
  [/borehole|water treatment|treated water|water supply|droplets/, Droplets],
  [/drinking water|dispenser/, GlassWater],
  [/gas/, Flame],
  [/waste|refuse|trash/, Trash2],

  [/swimming|pool|waves/, Waves],
  [/gym|fitness|dumbbell/, Dumbbell],
  [/kids|children|playground|play area/, Baby],
  [/garden|lawn|green area/, TreePine],
  [/outdoor seating|park\b|trees/, Trees],
  [/rooftop|view/, Sunrise],
  [/parking|garage|carport/, ParkingSquare],
  [/bbq|grill|barbecue|drumstick/, Drumstick],
  [/pet/, PawPrint],
  [/tarred|road access|good road/, Route],

  [/loading bay|truck|delivery/, Truck],
  [/high ceiling|ruler/, Ruler],
  [/meeting|conference|users/, Users],
  [/elevator|lift/, ArrowUpDown],
  [/cold storage|container/, Container],
  [/usercheck/, UserCheck],
  [/sauna|thermometer/, ThermometerSun],

  [/supermarket|shopping|mall|market/, ShoppingBag],
  [/hospital|clinic|pharmacy/, Hospital],
  [/school|university/, School],
  [/transport|bus|train|brt/, Bus],
  [/restaurant|eatery/, Utensils],
  [/car\b|vehicle/, Car],
  [/cable/, Cable],
];

const normalize = (name) =>
  String(typeof name === "object" && name ? name.label || name.name || name.id || "" : name || "")
    .toLowerCase()
    .replace(/^custom_/, "")
    .replace(/[_-]+/g, " ")
    .trim();

/** Lucide icon component for an amenity id, label or legacy icon name (LayoutGrid if unknown). */
export const getAmenityIcon = (name) => {
  const clean = normalize(name);
  if (!clean) return LayoutGrid;
  for (const [pattern, Icon] of RULES) if (pattern.test(clean)) return Icon;
  return LayoutGrid;
};

export default getAmenityIcon;
