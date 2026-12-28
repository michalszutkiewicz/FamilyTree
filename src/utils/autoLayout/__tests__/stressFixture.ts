import type { Gender, ParentChildSubtype, Person, Relationship } from '../../../types/family';

export interface StressTestFixture {
  people: Person[];
  relationships: Relationship[];
  metadata: {
    totalPeople: number;
    generations: number;
    multiPartnerIds: string[];
    singleParentIds: string[];
  };
}

/**
 * Generates a realistic, complex 64-person, 7-generation genealogical stress-test tree:
 * - 7 generations deep (1862 -> 2025)
 * - 2 separate founder lineages joined by a cross-branch marriage in Generation 2
 * - 4 multi-partner individuals (three with 2 spouses + children from each, and one with 3 spouses + children from all 3!)
 *   Deliberately includes parents older than both/all spouses to expose birth-year sorting bugs.
 * - 3 single parents (including a single parent who also has siblings)
 * - Adoptive children + blended/step-families + wide multi-sibling branches
 */
export function createComplexFamilyFixture(): StressTestFixture {
  const people: Person[] = [];
  const relationships: Relationship[] = [];
  let createdSeq = 1;
  let relSeq = 1;

  const addPerson = (
    id: string,
    fullName: string,
    gender: Gender,
    birthYear: number,
    deathYear?: number
  ) => {
    people.push({
      id,
      fullName,
      gender,
      colorTag: 'default',
      birthDate: String(birthYear),
      deathDate: deathYear ? String(deathYear) : undefined,
      position: { x: 0, y: 0 },
      createdAt: createdSeq,
      updatedAt: createdSeq++,
    });
  };

  const addPartner = (a: string, b: string, marriageDate?: string) => {
    relationships.push({
      id: `rel_p_${relSeq++}`,
      sourceId: a,
      targetId: b,
      type: 'partner',
      marriageDate,
    });
  };

  const addChild = (
    parentIds: string[],
    childId: string,
    subtype: ParentChildSubtype = 'biological'
  ) => {
    for (const pid of parentIds) {
      relationships.push({
        id: `rel_c_${relSeq++}`,
        sourceId: pid,
        targetId: childId,
        type: 'parent-child',
        subtype,
      });
    }
  };

  // =========================================================================
  // GENERATION 1 (1862–1868) — 4 founders (2 separate ancestor couples)
  // =========================================================================
  addPerson('g1_jan', 'Jan Kowalski', 'male', 1862, 1934);
  addPerson('g1_anna', 'Anna Kowalska', 'female', 1865, 1941);
  addPartner('g1_jan', 'g1_anna', '1884-06-14');

  addPerson('g1_tomasz', 'Tomasz Nowak', 'male', 1864, 1938);
  addPerson('g1_zofia', 'Zofia Nowak', 'female', 1867, 1945);
  addPartner('g1_tomasz', 'g1_zofia', '1887-09-20');

  // =========================================================================
  // GENERATION 2 (1885–1896) — 8 people
  // Includes Multi-Partner #1 (Stanisław: 2 wives, older than both!),
  // Single Parent #1 (Maria), and Cross-Branch Marriage (Józef + Katarzyna)
  // =========================================================================
  addPerson('g2_stanislaw', 'Stanisław Kowalski', 'male', 1885, 1958);
  addPerson('g2_helena', 'Helena Kowalska', 'female', 1888, 1916);
  addPerson('g2_jadwiga', 'Jadwiga Kowalska', 'female', 1894, 1972);
  addChild(['g1_jan', 'g1_anna'], 'g2_stanislaw');
  addPartner('g2_stanislaw', 'g2_helena', '1908-05-10');
  addPartner('g2_stanislaw', 'g2_jadwiga', '1918-10-12');

  addPerson('g2_maria', 'Maria Kowalska', 'female', 1889, 1966);
  addChild(['g1_jan', 'g1_anna'], 'g2_maria');

  addPerson('g2_jozef', 'Józef Kowalski', 'male', 1892, 1968);
  addChild(['g1_jan', 'g1_anna'], 'g2_jozef');

  addPerson('g2_katarzyna', 'Katarzyna Nowak-Kowalska', 'female', 1890, 1971);
  addChild(['g1_tomasz', 'g1_zofia'], 'g2_katarzyna');
  addPartner('g2_jozef', 'g2_katarzyna', '1913-07-04');

  addPerson('g2_henryk', 'Henryk Nowak', 'male', 1894, 1965);
  addPerson('g2_irena', 'Irena Nowak', 'female', 1896, 1979);
  addChild(['g1_tomasz', 'g1_zofia'], 'g2_henryk');
  addPartner('g2_henryk', 'g2_irena', '1917-04-22');

  // =========================================================================
  // GENERATION 3 (1910–1925) — 14 people
  // Includes Multi-Partner #2 (Piotr: 2 wives + adoptive child), Single Parent #2
  // =========================================================================
  // Children of Stanisław & Helena (1st marriage)
  addPerson('g3_adam', 'Adam Kowalski', 'male', 1910, 1986);
  addPerson('g3_halina', 'Halina Kowalska', 'female', 1912, 1991);
  addChild(['g2_stanislaw', 'g2_helena'], 'g3_adam');
  addPartner('g3_adam', 'g3_halina', '1934-08-18');

  addPerson('g3_ewa', 'Ewa Kowalska', 'female', 1913, 1995);
  addChild(['g2_stanislaw', 'g2_helena'], 'g3_ewa');

  // Children of Stanisław & Jadwiga (2nd marriage)
  addPerson('g3_piotr', 'Piotr Kowalski', 'male', 1919, 1998);
  addPerson('g3_krystyna', 'Krystyna Kowalska', 'female', 1921, 1948);
  addPerson('g3_wanda', 'Wanda Kowalska', 'female', 1925, 2008);
  addChild(['g2_stanislaw', 'g2_jadwiga'], 'g3_piotr');
  addPartner('g3_piotr', 'g3_krystyna', '1941-06-07');
  addPartner('g3_piotr', 'g3_wanda', '1950-09-16');

  addPerson('g3_barbara', 'Barbara Kowalska', 'female', 1922, 2004);
  addChild(['g2_stanislaw', 'g2_jadwiga'], 'g3_barbara');

  // Child of Single Parent #1 (Maria)
  addPerson('g3_wiktor', 'Wiktor Kowalski', 'male', 1916, 1990);
  addPerson('g3_elzbieta', 'Elżbieta Kowalska', 'female', 1918, 2001);
  addChild(['g2_maria'], 'g3_wiktor');
  addPartner('g3_wiktor', 'g3_elzbieta', '1940-05-11');

  // Children of Cross-Branch Couple (Józef & Katarzyna)
  addPerson('g3_marek', 'Marek Kowalski', 'male', 1915, 1989);
  addPerson('g3_janina', 'Janina Kowalska', 'female', 1917, 1999);
  addChild(['g2_jozef', 'g2_katarzyna'], 'g3_marek');
  addPartner('g3_marek', 'g3_janina', '1939-02-14');

  addPerson('g3_teresa', 'Teresa Kowalska', 'female', 1918, 2002);
  addChild(['g2_jozef', 'g2_katarzyna'], 'g3_teresa');

  // Children of Henryk & Irena
  addPerson('g3_kazimierz', 'Kazimierz Nowak', 'male', 1920, 1994);
  addPerson('g3_grazyna', 'Grażyna Nowak', 'female', 1922, 2005);
  addChild(['g2_henryk', 'g2_irena'], 'g3_kazimierz');
  addPartner('g3_kazimierz', 'g3_grazyna', '1945-10-06');

  addPerson('g3_danuta', 'Danuta Nowak', 'female', 1924, 2009);
  addChild(['g2_henryk', 'g2_irena'], 'g3_danuta');

  // =========================================================================
  // GENERATION 4 (1936–1956) — 18 people
  // Includes Multi-Partner #3 (Tadeusz: 2 wives) AND Multi-Partner #4 (Ryszard: 3 wives!)
  // =========================================================================
  // Children of Adam & Halina
  addPerson('g4_krzysztof', 'Krzysztof Kowalski', 'male', 1936, 2015);
  addPerson('g4_urszula', 'Urszula Kowalska', 'female', 1938, 2019);
  addChild(['g3_adam', 'g3_halina'], 'g4_krzysztof');
  addPartner('g4_krzysztof', 'g4_urszula', '1960-06-25');

  addPerson('g4_malgorzata', 'Małgorzata Kowalska', 'female', 1939);
  addChild(['g3_adam', 'g3_halina'], 'g4_malgorzata');

  // Children of Piotr & Krystyna (1st marriage)
  addPerson('g4_andrzej', 'Andrzej Kowalski', 'male', 1943);
  addPerson('g4_jolanta', 'Jolanta Kowalska', 'female', 1945);
  addChild(['g3_piotr', 'g3_krystyna'], 'g4_andrzej');
  addPartner('g4_andrzej', 'g4_jolanta', '1967-07-15');

  addPerson('g4_bozena', 'Bożena Kowalska', 'female', 1946);
  addChild(['g3_piotr', 'g3_krystyna'], 'g4_bozena');

  // Children of Piotr & Wanda (2nd marriage — includes adoptive child!)
  addPerson('g4_tadeusz', 'Tadeusz Kowalski', 'male', 1951);
  addPerson('g4_renata', 'Renata Kowalska', 'female', 1953);
  addPerson('g4_iwona', 'Iwona Kowalska', 'female', 1957);
  addChild(['g3_piotr', 'g3_wanda'], 'g4_tadeusz');
  addPartner('g4_tadeusz', 'g4_renata', '1973-08-04');
  addPartner('g4_tadeusz', 'g4_iwona', '1982-09-18');

  addPerson('g4_celina', 'Celina Kowalska', 'female', 1954);
  addChild(['g3_piotr', 'g3_wanda'], 'g4_celina', 'adoptive');

  // Children of Wiktor & Elżbieta
  addPerson('g4_pawel', 'Paweł Kowalski', 'male', 1942);
  addPerson('g4_marzena', 'Marzena Kowalska', 'female', 1944);
  addChild(['g3_wiktor', 'g3_elzbieta'], 'g4_pawel');
  addPartner('g4_pawel', 'g4_marzena', '1966-04-30');

  // Children of Marek & Janina — Ryszard has 3 SPOUSES!
  addPerson('g4_ryszard', 'Ryszard Kowalski', 'male', 1941);
  addPerson('g4_sylwia', 'Sylwia Kowalska', 'female', 1943);
  addPerson('g4_lidia', 'Lidia Kowalska', 'female', 1947);
  addPerson('g4_magda', 'Magda Kowalska', 'female', 1952);
  addChild(['g3_marek', 'g3_janina'], 'g4_ryszard');
  addPartner('g4_ryszard', 'g4_sylwia', '1963-06-12');
  addPartner('g4_ryszard', 'g4_lidia', '1971-05-22');
  addPartner('g4_ryszard', 'g4_magda', '1980-10-04');

  addPerson('g4_beata', 'Beata Kowalska', 'female', 1945);
  addChild(['g3_marek', 'g3_janina'], 'g4_beata');

  // Children of Kazimierz & Grażyna
  addPerson('g4_wojciech', 'Wojciech Nowak', 'male', 1947);
  addPerson('g4_edyta', 'Edyta Nowak', 'female', 1949);
  addChild(['g3_kazimierz', 'g3_grazyna'], 'g4_wojciech');
  addPartner('g4_wojciech', 'g4_edyta', '1971-08-28');

  // Child of Single Parent #2 (Danuta)
  addPerson('g4_stefan', 'Stefan Nowak', 'male', 1948);
  addChild(['g3_danuta'], 'g4_stefan');

  // =========================================================================
  // GENERATION 5 (1962–1985) — 14 people
  // Includes Single Parent #3 (Monika) + children from all 3 of Ryszard's marriages
  // =========================================================================
  addPerson('g5_michal', 'Michał Kowalski', 'male', 1962);
  addPerson('g5_katarzyna2', 'Katarzyna Kowalska', 'female', 1964);
  addChild(['g4_krzysztof', 'g4_urszula'], 'g5_michal');
  addPartner('g5_michal', 'g5_katarzyna2', '1987-07-11');

  addPerson('g5_lukasz', 'Łukasz Kowalski', 'male', 1969);
  addPerson('g5_martyna', 'Martyna Kowalska', 'female', 1971);
  addChild(['g4_andrzej', 'g4_jolanta'], 'g5_lukasz');
  addPartner('g5_lukasz', 'g5_martyna', '1994-06-18');

  addPerson('g5_monika', 'Monika Kowalska', 'female', 1972);
  addChild(['g4_andrzej', 'g4_jolanta'], 'g5_monika');

  // Children of Tadeusz & Renata (1st marriage)
  addPerson('g5_marcin', 'Marcin Kowalski', 'male', 1975);
  addPerson('g5_patrycja', 'Patrycja Kowalska', 'female', 1977);
  addChild(['g4_tadeusz', 'g4_renata'], 'g5_marcin');
  addPartner('g5_marcin', 'g5_patrycja', '2000-08-19');

  addPerson('g5_karolina', 'Karolina Kowalska', 'female', 1978);
  addChild(['g4_tadeusz', 'g4_renata'], 'g5_karolina');

  // Child of Tadeusz & Iwona (2nd marriage)
  addPerson('g5_dawid', 'Dawid Kowalski', 'male', 1984);
  addChild(['g4_tadeusz', 'g4_iwona'], 'g5_dawid');

  // Child of Paweł & Marzena
  addPerson('g5_tomasz2', 'Tomasz Kowalski', 'male', 1968);
  addChild(['g4_pawel', 'g4_marzena'], 'g5_tomasz2');

  // Children of Ryszard's 3 marriages (1 child per marriage!)
  addPerson('g5_robert', 'Robert Kowalski', 'male', 1965);
  addChild(['g4_ryszard', 'g4_sylwia'], 'g5_robert');

  addPerson('g5_joanna', 'Joanna Kowalska', 'female', 1973);
  addChild(['g4_ryszard', 'g4_lidia'], 'g5_joanna');

  addPerson('g5_rafal', 'Rafał Kowalski', 'male', 1982);
  addChild(['g4_ryszard', 'g4_magda'], 'g5_rafal');

  // Children of Wojciech & Edyta
  addPerson('g5_bartosz', 'Bartosz Nowak', 'male', 1973);
  addPerson('g5_paulina', 'Paulina Nowak', 'female', 1976);
  addChild(['g4_wojciech', 'g4_edyta'], 'g5_bartosz');
  addChild(['g4_wojciech', 'g4_edyta'], 'g5_paulina');

  // =========================================================================
  // GENERATION 6 (1989–2003) — 9 people
  // =========================================================================
  addPerson('g6_jakub', 'Jakub Kowalski', 'male', 1989);
  addPerson('g6_julia', 'Julia Kowalska', 'female', 1991);
  addChild(['g5_michal', 'g5_katarzyna2'], 'g6_jakub');
  addPartner('g6_jakub', 'g6_julia', '2014-09-06');

  addPerson('g6_zuzanna', 'Zuzanna Kowalska', 'female', 1992);
  addChild(['g5_michal', 'g5_katarzyna2'], 'g6_zuzanna');

  addPerson('g6_filip', 'Filip Kowalski', 'male', 1996);
  addPerson('g6_amelia', 'Amelia Kowalska', 'female', 1997);
  addChild(['g5_lukasz', 'g5_martyna'], 'g6_filip');
  addPartner('g6_filip', 'g6_amelia', '2020-07-18');

  // Child of Single Parent #3 (Monika)
  addPerson('g6_oliwier', 'Oliwier Kowalski', 'male', 1998);
  addChild(['g5_monika'], 'g6_oliwier');

  addPerson('g6_szymon', 'Szymon Kowalski', 'male', 2001);
  addPerson('g6_oliwia', 'Oliwia Kowalska', 'female', 2002);
  addChild(['g5_marcin', 'g5_patrycja'], 'g6_szymon');
  addPartner('g6_szymon', 'g6_oliwia', '2024-06-08');

  addPerson('g6_lena', 'Lena Kowalska', 'female', 2003);
  addChild(['g5_marcin', 'g5_patrycja'], 'g6_lena');

  // =========================================================================
  // GENERATION 7 (2016–2025) — 5 people (youngest generation at top)
  // =========================================================================
  addPerson('g7_leon', 'Leon Kowalski', 'male', 2016);
  addPerson('g7_hanna', 'Hanna Kowalska', 'female', 2019);
  addChild(['g6_jakub', 'g6_julia'], 'g7_leon');
  addChild(['g6_jakub', 'g6_julia'], 'g7_hanna');

  addPerson('g7_franciszek', 'Franciszek Kowalski', 'male', 2021);
  addPerson('g7_klara', 'Klara Kowalska', 'female', 2024);
  addChild(['g6_filip', 'g6_amelia'], 'g7_franciszek');
  addChild(['g6_filip', 'g6_amelia'], 'g7_klara');

  addPerson('g7_mikolaj', 'Mikołaj Kowalski', 'male', 2025);
  addChild(['g6_szymon', 'g6_oliwia'], 'g7_mikolaj');

  return {
    people,
    relationships,
    metadata: {
      totalPeople: people.length,
      generations: 7,
      multiPartnerIds: ['g2_stanislaw', 'g3_piotr', 'g4_tadeusz', 'g4_ryszard'],
      singleParentIds: ['g2_maria', 'g3_danuta', 'g5_monika'],
    },
  };
}

/**
 * Deterministically shuffles people & relationships (Mulberry32 PRNG) to prove the layout
 * algorithm is invariant to scrambled/out-of-order input arrays.
 */
export function createShuffledFixture(seed = 42): StressTestFixture {
  const base = createComplexFamilyFixture();
  let s = seed >>> 0;
  const rand = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const shuffle = <T,>(arr: T[]): T[] => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };
  return {
    people: shuffle(base.people),
    relationships: shuffle(base.relationships),
    metadata: base.metadata,
  };
}

/**
 * Dedicated edge-case torture fixture:
 * - Blended remarriage chain: S1 — A — B — S2 (children from all 3 unions!)
 * - 3-spouse individual with 2 children from each marriage (6 half-siblings)
 * - Single parent who later married a partner and had additional children
 */
export function createBlendedEdgeCaseFixture(): StressTestFixture {
  const people: Person[] = [];
  const relationships: Relationship[] = [];
  let createdSeq = 1;
  let relSeq = 1;

  const addP = (id: string, fullName: string, gender: Gender, birthYear: number) => {
    people.push({
      id,
      fullName,
      gender,
      colorTag: 'default',
      birthDate: String(birthYear),
      position: { x: 0, y: 0 },
      createdAt: createdSeq,
      updatedAt: createdSeq++,
    });
  };
  const addPartner = (a: string, b: string, marriageDate?: string) => {
    relationships.push({
      id: `b_p_${relSeq++}`,
      sourceId: a,
      targetId: b,
      type: 'partner',
      marriageDate,
    });
  };
  const addChild = (parents: string[], childId: string, subtype: ParentChildSubtype = 'biological') => {
    for (const pid of parents) {
      relationships.push({
        id: `b_c_${relSeq++}`,
        sourceId: pid,
        targetId: childId,
        type: 'parent-child',
        subtype,
      });
    }
  };

  // 1. Blended remarriage chain: S1 — A — B — S2
  addP('s1', 'Ewa Pierwsza', 'female', 1962);
  addP('a', 'Adam Środkowy', 'male', 1960);
  addP('b', 'Beata Druga', 'female', 1964);
  addP('s2', 'Marek Były', 'male', 1963);
  addPartner('s1', 'a', '1984');
  addPartner('a', 'b', '1994');
  addPartner('b', 's2', '1986');

  addP('c_s1a_1', 'Córka S1-A 1', 'female', 1986);
  addP('c_s1a_2', 'Syn S1-A 2', 'male', 1988);
  addChild(['s1', 'a'], 'c_s1a_1');
  addChild(['s1', 'a'], 'c_s1a_2');

  addP('c_ab_1', 'Syn A-B 1', 'male', 1996);
  addP('c_ab_2', 'Córka A-B 2', 'female', 1999);
  addChild(['a', 'b'], 'c_ab_1');
  addChild(['a', 'b'], 'c_ab_2');

  addP('c_bs2_1', 'Córka B-S2 1', 'female', 1987);
  addChild(['b', 's2'], 'c_bs2_1');

  // 2. 3-spouse person with 2 children from each marriage (6 half-siblings)
  addP('tri_p', 'Tomasz Trzykrotny', 'male', 1950);
  addP('tri_w1', 'Anna I', 'female', 1952);
  addP('tri_w2', 'Barbara II', 'female', 1956);
  addP('tri_w3', 'Celina III', 'female', 1961);
  addPartner('tri_p', 'tri_w1', '1972');
  addPartner('tri_p', 'tri_w2', '1981');
  addPartner('tri_p', 'tri_w3', '1991');

  addP('tri_c1a', 'Dziecko 1A', 'male', 1974);
  addP('tri_c1b', 'Dziecko 1B', 'female', 1976);
  addChild(['tri_p', 'tri_w1'], 'tri_c1a');
  addChild(['tri_p', 'tri_w1'], 'tri_c1b');

  addP('tri_c2a', 'Dziecko 2A', 'male', 1983);
  addP('tri_c2b', 'Dziecko 2B', 'female', 1985);
  addChild(['tri_p', 'tri_w2'], 'tri_c2a');
  addChild(['tri_p', 'tri_w2'], 'tri_c2b');

  addP('tri_c3a', 'Dziecko 3A', 'male', 1993);
  addP('tri_c3b', 'Dziecko 3B', 'female', 1995);
  addChild(['tri_p', 'tri_w3'], 'tri_c3a');
  addChild(['tri_p', 'tri_w3'], 'tri_c3b', 'adoptive');

  // 3. Single parent who also married later and had shared children
  addP('sp_p', 'Karolina Samodzielna', 'female', 1970);
  addP('sp_m', 'Piotr Późniejszy', 'male', 1972);
  addPartner('sp_p', 'sp_m', '2002');
  addP('sp_c_solo', 'Dziecko Solo', 'male', 1995);
  addP('sp_c_shared', 'Dziecko Wspólne', 'female', 2004);
  addChild(['sp_p'], 'sp_c_solo');
  addChild(['sp_p', 'sp_m'], 'sp_c_shared');

  return {
    people,
    relationships,
    metadata: {
      totalPeople: people.length,
      generations: 2,
      multiPartnerIds: ['a', 'b', 'tri_p'],
      singleParentIds: ['sp_p'],
    },
  };
}
