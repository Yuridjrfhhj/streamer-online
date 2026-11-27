// Concessionária: compra, guincho e venda de veículos.
import { CARS, CAR_COLORS, RULES } from '../../shared/data.js';
import { PLOTS, plotToWorld } from '../../shared/city.js';
import { houseLayout } from '../../shared/houses.js';
import { fail } from '../util.js';

// Vagas perto de casa: garagem (casa grande+), entrada da garagem e gramado da frente
function homeSpots(p) {
  const L = houseLayout(p.house.tier);
  const spots = [];
  if (p.house.tier >= 2) spots.push(L.carSpot);
  spots.push({ x: 21, z: 2.0, r: Math.PI }, { x: 15.5, z: 1.6, r: Math.PI / 2 }, { x: 11, z: 1.6, r: Math.PI / 2 });
  return spots;
}

export function freeSpot(g, p, exceptUid) {
  const pl = PLOTS[p.plot];
  const spots = homeSpots(p).map(s => {
    const [x, z] = plotToWorld(pl, s.x, s.z);
    return { x, z, r: s.r + pl.rot };
  });
  for (const s of spots) {
    // carro de quem está em outro servidor não está nesta cidade
    const sh = g.shardOf(p);
    const busy = g.data.cars.some(c => c.uid !== exceptUid && (!sh || sh.members.has(c.owner)) && Math.hypot(c.x - s.x, c.z - s.z) < 3);
    if (!busy) return s;
  }
  return spots[spots.length - 1];
}

export const carRpcs = {
  buyCar(p, a) {
    const def = CARS.find(c => c.id === a.id);
    if (!def) fail('Veículo não encontrado.');
    if (p.cars.length >= RULES.maxCars) fail(`Sua garagem só comporta ${RULES.maxCars} veículos.`);
    const color = CAR_COLORS.includes(a.color) ? a.color : CAR_COLORS[0];
    this.spend(p, def.price, `Veículo: ${def.name}`);
    const s = freeSpot(this, p);
    const car = { uid: 'c' + this.uid(), owner: p.id, id: def.id, color, x: s.x, z: s.z, r: s.r };
    this.data.cars.push(car);
    p.cars.push(car.uid);
    this.dirtyCars = true;
    this.markMe(p);
    this.chatLocal(p, `🚗 ${p.name} comprou um ${def.name}!`);
    return car.uid;
  },

  towCar(p, a) {
    const car = this.data.cars.find(c => c.uid === a.uid && c.owner === p.id);
    if (!car) fail('Veículo não encontrado.');
    for (const c of this.online.values()) if (c.car === car.uid) fail('Saia do carro antes de chamar o guincho.');
    this.spend(p, RULES.towPrice, 'Guincho');
    const s = freeSpot(this, p, car.uid);
    Object.assign(car, { x: s.x, z: s.z, r: s.r });
    this.dirtyCars = true;
    return true;
  },

  sellCar(p, a) {
    const car = this.data.cars.find(c => c.uid === a.uid && c.owner === p.id);
    if (!car) fail('Veículo não encontrado.');
    for (const c of this.online.values()) if (c.car === car.uid) fail('Saia do carro antes de vender.');
    const def = CARS.find(c => c.id === car.id);
    const value = Math.round(def.price * RULES.carSellRate);
    this.data.cars.splice(this.data.cars.indexOf(car), 1);
    p.cars = p.cars.filter(u => u !== car.uid);
    this.earn(p, value, `Venda: ${def.name}`);
    this.dirtyCars = true;
    this.markMe(p);
    return value;
  },
};
