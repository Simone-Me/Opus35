-- Composers, works and dance shows that OpenOpus does not have, and the works
-- it calls "Stage" that are ballets. Run it after every catalog load or seed:
-- a seed writes "Stage" again. Safe to run more than once.

begin;

create temporary table new_composers (
  name text, complete_name text, role text, epoch text, birth integer, death integer
) on commit drop;

insert into new_composers values
  ('Adam', 'Adolphe Adam', 'composer', 'Early Romantic', 1803, 1856),
  ('Adès', 'Thomas Adès', 'composer', '21st Century', 1971, null),
  ('Desplat', 'Alexandre Desplat', 'composer', '21st Century', 1961, null),
  ('Dusapin', 'Pascal Dusapin', 'composer', '21st Century', 1955, null),
  ('Hérold', 'Ferdinand Hérold', 'composer', 'Early Romantic', 1791, 1833),
  ('Hisaishi', 'Joe Hisaishi', 'composer', '21st Century', 1950, null),
  ('Minkus', 'Ludwig Minkus', 'composer', 'Romantic', 1826, 1917),
  ('Richter', 'Max Richter', 'composer', '21st Century', 1966, null),
  ('Spontini', 'Gaspare Spontini', 'composer', 'Early Romantic', 1774, 1851),
  ('Bausch', 'Pina Bausch', 'choreographer', null, 1940, 2009),
  ('Ek', 'Mats Ek', 'choreographer', null, 1945, null),
  ('Eyal', 'Sharon Eyal', 'choreographer', null, 1971, null),
  ('Forsythe', 'William Forsythe', 'choreographer', null, 1949, null),
  ('Inger', 'Johan Inger', 'choreographer', null, 1967, null),
  ('(LA)HORDE', '(LA)HORDE', 'choreographer', null, null, null),
  ('Lehlouh', 'Saïdo Lehlouh', 'choreographer', null, null, null),
  ('Morau', 'Marcos Morau', 'choreographer', null, 1982, null),
  ('Papadopoulos', 'Christos Papadopoulos', 'choreographer', null, null, null),
  ('Peeping Tom', 'Peeping Tom', 'choreographer', null, null, null),
  ('Pite', 'Crystal Pite', 'choreographer', null, 1970, null),
  ('Preljocaj', 'Angelin Preljocaj', 'choreographer', null, 1957, null),
  ('Robbins', 'Jerome Robbins', 'choreographer', null, 1918, 1998),
  ('Tao Ye', 'Tao Ye', 'choreographer', null, 1985, null);

insert into public.composers (name, complete_name, role, epoch, birth, death)
select * from new_composers n
where not exists (
  select 1 from public.composers c where lower(c.complete_name) = lower(n.complete_name)
);

create temporary table new_works (
  composer text, title text, genre text, year integer
) on commit drop;

insert into new_works values
  ('Adolphe Adam', 'Giselle, ou Les Wilis', 'Ballet', 1841),
  ('Adolphe Adam', 'Le corsaire', 'Ballet', 1856),
  ('Adolphe Adam', 'Le postillon de Lonjumeau', 'Stage', 1836),
  ('Adolphe Adam', 'Si j''étais roi', 'Stage', 1852),
  ('Adolphe Adam', 'Cantique de Noël (Minuit, chrétiens)', 'Vocal', 1847),
  ('Thomas Adès', 'The Exterminating Angel', 'Stage', 2016),
  ('Thomas Adès', 'The Tempest', 'Stage', 2004),
  ('Thomas Adès', 'Powder Her Face', 'Stage', 1995),
  ('Thomas Adès', 'Dante', 'Ballet', 2021),
  ('Thomas Adès', 'Asyla', 'Orchestral', 1997),
  ('Thomas Adès', 'Violin Concerto, "Concentric Paths"', 'Orchestral', 2005),
  ('Thomas Adès', 'Arcadiana, for string quartet', 'Chamber', 1994),
  ('Alexandre Desplat', 'The Imitation Game', 'Stage', 2014),
  ('Alexandre Desplat', 'Harry Potter and the Deathly Hallows', 'Stage', 2010),
  ('Alexandre Desplat', 'The King''s Speech', 'Stage', 2010),
  ('Alexandre Desplat', 'The Tree of Life', 'Stage', 2011),
  ('Alexandre Desplat', 'Little Women', 'Stage', 2019),
  ('Alexandre Desplat', 'The Shape of Water', 'Stage', 2017),
  ('Alexandre Desplat', 'Fantastic Mr. Fox', 'Stage', 2009),
  ('Alexandre Desplat', 'The Grand Budapest Hotel', 'Stage', 2014),
  ('Pascal Dusapin', 'Il viaggio, Dante', 'Stage', 2022),
  ('Pascal Dusapin', 'Penthesilea', 'Stage', 2015),
  ('Pascal Dusapin', 'Macbeth Underworld', 'Stage', 2019),
  ('Pascal Dusapin', 'Passion', 'Stage', 2008),
  ('Ferdinand Hérold', 'La fille mal gardée', 'Ballet', 1828),
  ('Ferdinand Hérold', 'Zampa, ou La fiancée de marbre', 'Stage', 1831),
  ('Ferdinand Hérold', 'Le pré aux clercs', 'Stage', 1832),
  ('Joe Hisaishi', 'Concerto for Orchestra', 'Orchestral', null),
  ('Joe Hisaishi', 'My Neighbor Totoro', 'Stage', 1988),
  ('Joe Hisaishi', 'Princess Mononoke', 'Stage', 1997),
  ('Joe Hisaishi', 'Spirited Away', 'Stage', 2001),
  ('Joe Hisaishi', 'Howl''s Moving Castle', 'Stage', 2004),
  ('Ludwig Minkus', 'Don Quixote', 'Ballet', 1869),
  ('Ludwig Minkus', 'La Bayadère', 'Ballet', 1877),
  ('Ludwig Minkus', 'Paquita, Grand pas classique', 'Ballet', 1881),
  ('Max Richter', 'In a Landscape', 'Chamber', 2024),
  ('Max Richter', 'The Blue Notebooks', 'Chamber', 2004),
  ('Max Richter', 'Recomposed by Max Richter: Vivaldi, The Four Seasons', 'Orchestral', 2012),
  ('Max Richter', 'Sleep', 'Chamber', 2015),
  ('Max Richter', 'Infra', 'Ballet', 2008),
  ('Max Richter', 'Woolf Works', 'Ballet', 2015),
  ('Max Richter', 'MADDADDAM', 'Ballet', 2022),
  ('Gaspare Spontini', 'La vestale', 'Stage', 1807),
  ('Gaspare Spontini', 'Fernand Cortez, ou La conquête du Mexique', 'Stage', 1809),
  ('Gaspare Spontini', 'Olimpie', 'Stage', 1819),
  ('Gaspare Spontini', 'Agnes von Hohenstaufen', 'Stage', 1829),
  -- Ballets on pieces of one composer, arranged after their death: no year.
  ('Franz Liszt', 'Mayerling, ballet by Kenneth MacMillan', 'Ballet', null),
  ('Pyotr Ilyich Tchaikovsky', 'Onegin, ballet by John Cranko', 'Ballet', null),
  ('Wolfgang Amadeus Mozart', 'Le Parc, ballet by Angelin Preljocaj', 'Ballet', null),
  ('Jules Massenet', 'L''histoire de Manon, ballet by Kenneth MacMillan', 'Ballet', null),
  ('Maurice Ravel', 'Oiseaux tristes, for orchestra (arr. Colin Matthews)', 'Orchestral', null),
  ('Claude Debussy', 'Kaguyahime, ballet by Jo Kanamori', 'Ballet', null),
  ('George Gershwin', 'Who Cares?, ballet by George Balanchine', 'Ballet', null),
  ('Gabriel Fauré', 'Élégie, for cello and piano, op. 24', 'Chamber', 1880),
  ('Frédéric Chopin', 'Les Sylphides (Chopiniana), ballet by Michel Fokine', 'Ballet', null),
  ('Frédéric Chopin', 'La dame aux camélias, ballet by John Neumeier', 'Ballet', null),
  ('Frédéric Chopin', 'In the Night, ballet by Jerome Robbins', 'Ballet', null),
  ('Frédéric Chopin', 'The Concert, ballet by Jerome Robbins', 'Ballet', null),
  ('Pina Bausch', 'Café Müller', 'Dance', 1978),
  ('Pina Bausch', 'Kontakthof', 'Dance', 1978),
  ('Pina Bausch', 'Nelken', 'Dance', 1982),
  ('Pina Bausch', 'Palermo Palermo', 'Dance', 1989),
  ('Pina Bausch', 'Vollmond', 'Dance', 2006),
  ('Mats Ek', 'Appartement', 'Dance', 2000),
  ('Sharon Eyal', 'OCD Love', 'Dance', 2015),
  ('Sharon Eyal', 'Vers la mort', 'Dance', 2025),
  ('William Forsythe', 'In the Middle, Somewhat Elevated', 'Dance', 1987),
  ('William Forsythe', 'Rearray', 'Dance', 2011),
  ('William Forsythe', 'Blake Works I', 'Dance', 2016),
  ('Johan Inger', 'Impasse', 'Dance', 2020),
  ('(LA)HORDE', 'Marry Me in Bassiani', 'Dance', 2019),
  ('(LA)HORDE', 'Room With A View', 'Dance', 2020),
  ('(LA)HORDE', 'Age of Content', 'Dance', 2023),
  ('Saïdo Lehlouh', 'Apaches', 'Dance', 2018),
  ('Marcos Morau', 'Afanador', 'Dance', 2023),
  ('Christos Papadopoulos', 'Larsen C', 'Dance', 2021),
  ('Christos Papadopoulos', 'Mycelium', 'Dance', 2023),
  ('Christos Papadopoulos', 'Ties Unseen', 'Dance', 2024),
  ('Christos Papadopoulos', 'My Fierce Ignorant Step', 'Dance', 2025),
  ('Peeping Tom', '32 rue Vandenbranden', 'Dance', 2009),
  ('Peeping Tom', 'Vader', 'Dance', 2014),
  ('Peeping Tom', 'Moeder', 'Dance', 2016),
  ('Peeping Tom', 'Kind', 'Dance', 2019),
  ('Peeping Tom', 'Chroniques', 'Dance', 2025),
  ('Crystal Pite', 'Solo Echo', 'Dance', 2012),
  ('Crystal Pite', 'Betroffenheit', 'Dance', 2015),
  ('Crystal Pite', 'The Seasons'' Canon', 'Dance', 2016),
  ('Crystal Pite', 'Body and Soul', 'Dance', 2019),
  ('Crystal Pite', 'Figures in Extinction', 'Dance', null),
  ('Angelin Preljocaj', 'Licht', 'Dance', 2025),
  ('Tao Ye', '13', 'Dance', null),
  ('Tao Ye', '14', 'Dance', null);

do $$
declare
  v_missing text;
begin
  select string_agg(distinct n.composer, ', ') into v_missing
  from new_works n
  where not exists (select 1 from public.composers c where lower(c.complete_name) = lower(n.composer));

  if v_missing is not null then
    raise exception 'Composers not found: %', v_missing;
  end if;
end;
$$;

insert into public.works (composer_id, title, genre, publication_year)
select c.id, n.title, n.genre, n.year
from new_works n
join public.composers c on lower(c.complete_name) = lower(n.composer)
where not exists (
  select 1 from public.works w
  where w.composer_id = c.id and lower(trim(w.title)) = lower(n.title)
);

-- Ballets among the OpenOpus "Stage" works, by OpenOpus id.
update public.works
set genre = 'Ballet'
where genre = 'Stage' and openopus_id in (
  7553, 7600, 7623, -- Tchaikovsky
  22389, 22391, 22426, 22427, 22447, 22456, 22457, 22466, 22503, 22505, -- Stravinsky
  21519, 21528, 21537, 21554, 21569, 21639, -- Prokofiev
  23025, 23027, 23029, -- Delibes
  5036, 5044, 5054, 13191, 13301, 13318, 14161, -- Ravel, Debussy, Dukas
  28099, 2914, 2931, 2477, 2485, 5677, 4719, 17299, -- Falla, Ginastera, Mignone, Villa-Lobos, Braga Santos
  20331, 20334, 20356, 27207, 27211, -- Glazunov, Khachaturian
  13124, 13126, 13147, 13160, 13179, 25103, 25118, 25120, -- Satie, Poulenc
  14347, 14353, 14384, 14415, 14452, 15880, 15899, 15905, 24909, -- Milhaud, Roussel, Honegger
  14645, 14659, 4211, 4232, 915, 1116, -- Bartók, Szymanowski, Martinů
  19501, 19512, 19537, 19557, 19568, 15465, 15474, 3595, 4907, -- Copland, Bernstein, Hanson, Cage
  3898, 3986, 4086, 19340, 2820, 2837, -- Shostakovich, Britten, Vaughan Williams
  17459, 17520, 17377, 17389, 19758, 15190, 10632, -- Henze, Hindemith, Strauss, Weill, Rihm
  16290, 16380, 10721, 14560, 14632, 5271, 15395, 3538, -- Beethoven, Gluck, Massenet, Lalo, Offenbach, Widor
  19863, 19900, 19917, 19927, 28095, 15317, 1515, -- Respighi, Berio, Xenakis
  840, 852, 855, 865, 880, 887, 890, 894 -- Lully
);

commit;
