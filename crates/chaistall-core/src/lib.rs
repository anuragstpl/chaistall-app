//! Chai Stall Story core: the spots around town where the stall can stand, who comes by on a
//! day (strangers and the regulars, each with a story that moves on when they're served well),
//! what they order, how well a brew matches the order, pay and tips, upgrades, new spots, and
//! the player's progress. The stall, the pan and the people are drawn on screen; the screens
//! report each brew and the core judges it.

mod rng;

use rng::Rng;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

// ---- the town ----------------------------------------------------------------------------------

/// Where the stall can stand: id, name, price to move there, stars needed, a line about it.
pub const SPOTS: [(&str, &str, u32, u32, &str); 6] = [
    ("lane", "Neem Tree Lane", 0, 0, "A quiet lane with a big neem tree. Where it all starts."),
    ("college", "College Gate", 400, 6, "Students between lectures. Cheap, sweet and in a hurry."),
    ("station", "Railway Station", 1100, 15, "Commuters and travellers. Big tips if you're quick."),
    ("market", "Old Market", 2200, 27, "Shopkeepers and shoppers. They know their chai."),
    ("ghats", "River Ghats", 3800, 42, "Pilgrims, boatmen and tourists at sunrise."),
    ("office", "Tech Park", 6000, 60, "Office folk who want it strong. Very strong."),
];

pub fn spot_index(id: &str) -> Option<usize> {
    SPOTS.iter().position(|s| s.0 == id)
}

// ---- what people order --------------------------------------------------------------------------

pub const SPICES: [&str; 4] = ["masala", "ginger", "elaichi", "none"];
pub const SNACKS: [&str; 5] = ["biscuit", "rusk", "samosa", "bun_maska", "pakora"];

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Order {
    /// masala, ginger, elaichi or none.
    pub spice: String,
    /// Spoons of sugar, 0 to 3.
    pub sugar: u32,
    /// Spoons of tea leaves: 1 normal, 2 kadak (strong).
    pub leaves: u32,
    /// Glasses of it (friends order together).
    pub cups: u32,
    /// In a clay kulhad instead of a glass.
    pub kulhad: bool,
    pub snacks: Vec<String>,
}

impl Order {
    pub fn price(&self) -> u32 {
        let tea = match self.spice.as_str() {
            "none" => 10,
            "elaichi" => 14,
            _ => 15,
        } + if self.leaves >= 2 { 3 } else { 0 }
            + if self.kulhad { 5 } else { 0 };
        let snacks: u32 = self
            .snacks
            .iter()
            .map(|s| match s.as_str() {
                "biscuit" => 5,
                "rusk" => 6,
                "samosa" => 15,
                "bun_maska" => 18,
                "pakora" => 20,
                _ => 0,
            })
            .sum();
        tea * self.cups + snacks
    }
}

/// What the player made.
#[derive(Deserialize, Clone, Debug, Default)]
pub struct Brew {
    pub spice: String,
    pub sugar: u32,
    pub leaves: u32,
    pub cups: u32,
    #[serde(default)]
    pub kulhad: bool,
    #[serde(default)]
    pub snacks: Vec<String>,
    /// How the boil went: 0 raw .. 1 perfect .. (over 1 = boiled over); the screen sends where the
    /// pour landed on the boil meter, 0..1.4.
    pub boil: f64,
    /// How long they waited, as a share of their patience (0 none .. 1 gave up).
    pub waited: f64,
}

#[derive(Serialize, Clone, Debug, Default)]
pub struct Judged {
    /// 0..3 hearts.
    pub hearts: u32,
    pub pay: u32,
    pub tip: u32,
    /// What was off, for the customer's words: "sugar", "spice", "strength", "boil_raw", "boil_over", "cups", "snacks", "kulhad".
    pub off: Vec<String>,
    pub boil: String,
}

pub fn boil_word(b: f64) -> &'static str {
    if b < 0.55 {
        "raw"
    } else if b < 0.8 {
        "light"
    } else if b <= 1.05 {
        "perfect"
    } else if b <= 1.2 {
        "dark"
    } else {
        "over"
    }
}

pub fn judge(o: &Order, b: &Brew, tip_rate: f64) -> Judged {
    let mut off = vec![];
    let mut score = 10.0;
    if b.spice != o.spice {
        off.push("spice".into());
        score -= 3.0;
    }
    if b.sugar != o.sugar {
        off.push("sugar".into());
        score -= 1.5 * (b.sugar as f64 - o.sugar as f64).abs().min(2.0);
    }
    if b.leaves != o.leaves {
        off.push("strength".into());
        score -= 2.0;
    }
    if b.cups < o.cups {
        off.push("cups".into());
        score -= 3.0;
    }
    if o.kulhad && !b.kulhad {
        off.push("kulhad".into());
        score -= 1.0;
    }
    let mut want = o.snacks.clone();
    want.sort();
    let mut got = b.snacks.clone();
    got.sort();
    if want != got {
        off.push("snacks".into());
        score -= 2.0;
    }
    let bw = boil_word(b.boil);
    match bw {
        "raw" => {
            off.push("boil_raw".into());
            score -= 3.0;
        }
        "light" | "dark" => score -= 1.0,
        "over" => {
            off.push("boil_over".into());
            score -= 3.0;
        }
        _ => {}
    }
    score -= 2.5 * b.waited.clamp(0.0, 1.0);
    let hearts = if score >= 8.5 {
        3
    } else if score >= 6.0 {
        2
    } else if score >= 3.0 {
        1
    } else {
        0
    };
    // they pay for what they asked for (half if it's wrong); tips follow the hearts
    let price = o.price();
    let pay = if hearts == 0 { price / 2 } else { price };
    let tip = ((price as f64) * tip_rate * [0.0, 0.05, 0.2, 0.45][hearts as usize]).round() as u32;
    Judged { hearts, pay, tip, off, boil: bw.into() }
}

// ---- the regulars -------------------------------------------------------------------------------

/// A regular: id, name, who they are, the spot they come to, their usual, and their story (one
/// beat a visit served well).
pub struct Regular {
    pub id: &'static str,
    pub name: &'static str,
    pub who: &'static str,
    pub spot: &'static str,
    /// spice, sugar, leaves, snack ("" for none)
    pub usual: (&'static str, u32, u32, &'static str),
    pub story: &'static [&'static str],
}

pub const REGULARS: [Regular; 12] = [
    Regular { id: "ravi", name: "Ravi", who: "an engineering student", spot: "lane", usual: ("masala", 2, 1, "biscuit"), story: &[
        "Exams start Monday. I haven't slept. One masala, please. Make it two. No, one.",
        "First paper done! I think I passed. I think.",
        "Result day. I can't look. You look. ... I PASSED?!",
        "I got an interview! Do I look like an engineer? Tell me I look like an engineer.",
        "I got the job! In Pune! I'll miss this chai.",
        "Home for Diwali. Pune chai is fine. Yours is better.",
        "Brought my first salary sweets for you. Don't argue.",
    ] },
    Regular { id: "meena", name: "Meena Aunty", who: "who runs the tailoring shop", spot: "lane", usual: ("elaichi", 1, 1, "rusk"), story: &[
        "Elaichi, beta. Not too sweet. My doctor is watching.",
        "My daughter Priya is getting married! Three months to plan everything!",
        "The caterer cancelled. The CATERER. Give me something strong.",
        "We found a new caterer. Your chai is coming to the wedding, by the way.",
        "The wedding was beautiful. Everyone asked who made the chai!",
        "Priya is expecting. I'm going to be a nani!",
    ] },
    Regular { id: "raju", name: "Raju", who: "the auto-rickshaw driver", spot: "lane", usual: ("ginger", 3, 2, ""), story: &[
        "Kadak, extra sugar. I've been driving since five.",
        "I'm saving for my own auto. Renting is killing me.",
        "Half way there! Twenty more thousand.",
        "A passenger left a bag of cash in my auto. I took it to the police. Right?",
        "The owner gave me a reward! Enough for the auto!",
        "Meet Laxmi! My own auto. First ride is free for you.",
    ] },
    Regular { id: "clara", name: "Clara", who: "a backpacker from Lisbon", spot: "college", usual: ("masala", 1, 1, "samosa"), story: &[
        "One masala chai, please. Is that how you say it? Masala?",
        "I learned a new word. 'Kadak'. It means strong! Like me!",
        "I'm staying another month. Maybe two. The chai is the reason.",
        "I'm teaching English at the school now!",
        "My parents are visiting. I told them about you. They want the samosas.",
        "I'm going home tomorrow. Teach me to make this before I go?",
    ] },
    Regular { id: "kabir", name: "Kabir", who: "a poet with a notebook", spot: "college", usual: ("none", 0, 2, ""), story: &[
        "Black. No sugar. Life is bitter enough.",
        "I wrote a poem about your stall. It rhymes 'kettle' with 'nettle'.",
        "A publisher read my poems. A real publisher!",
        "They want a whole book. I've written one line.",
        "The book is done. Chapter seven is about this bench.",
        "Book launch tonight. You're on page forty-two.",
    ] },
    Regular { id: "pandey", name: "Inspector Pandey", who: "from the station across the road", spot: "station", usual: ("ginger", 2, 2, "pakora"), story: &[
        "Ginger, kadak. And I'm watching your licence, mind you.",
        "Busy night. Someone stole a goat. A whole goat.",
        "We found the goat. It was in the mayor's garden.",
        "My son wants to be a dancer, not a policeman. What do I do?",
        "I went to his show. He was... wonderful. Don't tell anyone I cried.",
    ] },
    Regular { id: "dolly", name: "Dolly", who: "who sells flowers by the platform", spot: "station", usual: ("elaichi", 2, 1, "bun_maska"), story: &[
        "Elaichi and bun maska. The trains are late again.",
        "I'm learning to read. My grandson teaches me in the evenings.",
        "I read the whole menu board today. Every word!",
        "I read a newspaper. It was full of bad news. I'll stick to menus.",
        "I'm opening a proper flower shop! With a sign I can read!",
    ] },
    Regular { id: "sethji", name: "Seth-ji", who: "the cloth merchant", spot: "market", usual: ("masala", 2, 1, "samosa"), story: &[
        "Masala, and a samosa. Business is slow.",
        "Online shops are eating my customers. Nobody touches the cloth any more.",
        "My granddaughter put my shop on the internet. Is that allowed?",
        "Orders from Canada! For my silk! Canada!",
        "I'm hiring two boys. And buying chai for the whole street.",
    ] },
    Regular { id: "noor", name: "Noor", who: "a girl who sketches the street", spot: "market", usual: ("ginger", 1, 1, "biscuit"), story: &[
        "Ginger, please. Mind if I draw your stall?",
        "I'm entering a drawing competition. The theme is 'home'.",
        "I drew this lane. With you in it.",
        "I won second prize! First prize drew a sunset. Everyone draws a sunset.",
        "The drawing is in a gallery now. You're famous.",
    ] },
    Regular { id: "baba", name: "Boatman Bholu", who: "who rows tourists at dawn", spot: "ghats", usual: ("masala", 3, 2, "rusk"), story: &[
        "Masala, kadak, sweet. The river was cold this morning.",
        "My boat has a leak. I bail and row, bail and row.",
        "The tourists fixed my boat! A carpenter from Norway!",
        "I named the boat after you. Don't laugh.",
        "Fifty years on this river. Today I'll just sit and drink chai.",
    ] },
    Regular { id: "anya", name: "Anya", who: "a coder on night shift", spot: "office", usual: ("none", 0, 2, ""), story: &[
        "Black. Strongest you have. The server is down.",
        "The server is up. My manager is down.",
        "I'm building my own app. On weekends. And nights. And chai breaks.",
        "Ten thousand people use my app! It tells you where the good chai is.",
        "Your stall is the top pick in my app. You're welcome.",
    ] },
    Regular { id: "vikram", name: "Vikram", who: "a manager in a hurry", spot: "office", usual: ("masala", 1, 2, "bun_maska"), story: &[
        "Quick! Masala, kadak. Meeting in four minutes.",
        "I took a whole lunch break today. First time in a year.",
        "I'm learning the tabla. My wife says it's a mid-life crisis.",
        "First concert at the community hall! Three people came. One was my mother.",
        "I quit my job. I'm opening a music school. Ask me if I'm scared.",
    ] },
];

pub fn regular(id: &str) -> Option<&'static Regular> {
    REGULARS.iter().find(|r| r.id == id)
}

// ---- a day at the stall ------------------------------------------------------------------------

#[derive(Serialize, Clone, Debug)]
pub struct Customer {
    /// Seed of how a stranger looks; regulars have their own look on screen.
    pub look: u32,
    pub regular: Option<String>,
    pub name: String,
    /// How many visits of a regular's story came before this one (0: the first time you meet).
    pub beat: u32,
    /// What they say when they arrive (a regular's next story beat).
    pub line: String,
    /// Seconds into the day when they walk up.
    pub at: f64,
    /// Seconds they'll wait before leaving.
    pub patience: f64,
    pub order: Order,
}

#[derive(Serialize, Clone, Debug)]
pub struct Day {
    pub n: u32,
    pub spot: String,
    pub spot_name: String,
    pub customers: Vec<Customer>,
    pub spices: Vec<String>,
    pub snacks: Vec<String>,
    pub kulhad: bool,
    /// How long the boil takes (s) and how wide the perfect window is (share of the meter).
    pub boil_secs: f64,
    pub window: f64,
    pub cups_max: u32,
}

const STRANGER_LINES: [&str; 14] = [
    "One chai, please!", "Chai, bhaiya!", "What's good today?", "Make it quick, my bus is coming!", "Do you have anything sweet?",
    "Two minutes of peace and a chai. Please.", "Is this the famous stall?", "My friend said you make the best chai.",
    "Hot chai, it's cold out!", "Make it like my grandma's.", "Chai for me and my friend!", "Just a small one.",
    "I've been waiting all morning for this.", "First chai of the day!",
];

impl Day {
    pub fn make(n: u32, spot: usize, s: &Save, daily: Option<i32>) -> Day {
        let mut r = Rng::new(match daily {
            Some(d) => 0xC4A1 ^ (d as u64).wrapping_mul(0x9E3779B97F4A7C15),
            None => 0xC4A1 + n as u64 * 977 + spot as u64 * 31,
        });
        let up = &s.up;
        let spices: Vec<String> = SPICES.iter().take(1 + up.recipes.min(2) as usize).chain(std::iter::once(&"none")).map(|x| x.to_string()).collect();
        let snacks: Vec<String> = SNACKS.iter().take(1 + up.snacks as usize).map(|x| x.to_string()).collect();
        let kulhad = up.kulhad > 0;
        let count = (6 + n.min(6) + up.bench * 2) as usize;
        let mut customers = Vec::new();
        // the regulars of this spot whose story isn't over come by: one or two a day
        let here: Vec<&Regular> = REGULARS
            .iter()
            .filter(|rg| spot_index(rg.spot) == Some(spot))
            .filter(|rg| (s.story(rg.id) as usize) < rg.story.len())
            .collect();
        let mut regs: Vec<&Regular> = here.clone();
        r.shuffle(&mut regs);
        regs.truncate(if n <= 1 { 1 } else { 2 });
        let slots: Vec<usize> = {
            let mut v: Vec<usize> = (1..count).collect();
            r.shuffle(&mut v);
            v.truncate(regs.len());
            v
        };
        let gap = (22.0 - n.min(10) as f64 * 0.8).max(14.0);
        let mut t = 2.0;
        for i in 0..count {
            let reg = slots.iter().position(|&x| x == i).map(|k| regs[k]);
            let order = match reg {
                Some(rg) => {
                    let (sp, sugar, leaves, snack) = rg.usual;
                    let sp = if spices.iter().any(|x| x == sp) { sp } else { "none" };
                    let snack = if !snack.is_empty() && snacks.iter().any(|x| x == snack) { vec![snack.to_string()] } else { vec![] };
                    Order { spice: sp.into(), sugar, leaves, cups: 1, kulhad: kulhad && r.chance(0.3), snacks: snack }
                }
                None => {
                    let hard = n >= 3;
                    let spice = r.pick(&spices).clone();
                    let sugar = r.range(0, 3) as u32;
                    let leaves = if hard && r.chance(0.3) { 2 } else { 1 };
                    let cups = (if n >= 2 && r.chance(0.22) { 2 } else if n >= 5 && r.chance(0.1) { 3 } else { 1 }).min(2 + up.pan);
                    let mut sn = vec![];
                    if r.chance(0.45) {
                        sn.push(r.pick(&snacks).clone());
                    }
                    if n >= 4 && r.chance(0.15) {
                        sn.push(r.pick(&snacks).clone());
                    }
                    Order { spice, sugar, leaves, cups, kulhad: kulhad && r.chance(0.25), snacks: sn }
                }
            };
            let line = match reg {
                Some(rg) => rg.story[s.story(rg.id) as usize].to_string(),
                None => r.pick(&STRANGER_LINES).to_string(),
            };
            customers.push(Customer {
                look: (r.next_u64() % 1_000_000) as u32 + 1,
                regular: reg.map(|rg| rg.id.to_string()),
                name: reg.map(|rg| rg.name.to_string()).unwrap_or_default(),
                beat: reg.map(|rg| s.story(rg.id)).unwrap_or(0),
                line,
                at: t,
                patience: (if reg.is_some() { 75.0 } else { 55.0 }) + up.decor as f64 * 8.0 - n.min(10) as f64 * 1.5,
                order,
            });
            t += gap * (0.6 + r.f() * 0.8);
        }
        let (id, name, ..) = SPOTS[spot];
        Day {
            n,
            spot: id.into(),
            spot_name: name.into(),
            customers,
            spices,
            snacks,
            kulhad,
            boil_secs: 6.0 - up.stove as f64 * 1.2,
            window: 0.25 + up.stove as f64 * 0.04,
            cups_max: 2 + up.pan * 1,
        }
    }
}

// ---- progress -----------------------------------------------------------------------------------

const UPGRADES: [(&str, &[u32]); 7] = [
    ("recipes", &[150, 400]),
    ("snacks", &[120, 300, 600, 1000]),
    ("pan", &[200, 550]),
    ("stove", &[250, 700]),
    ("kulhad", &[350]),
    ("bench", &[300, 800]),
    ("decor", &[180, 420, 900]),
];

pub fn price(what: &str, have: u32) -> Option<u32> {
    let (_, p) = UPGRADES.iter().find(|(w, _)| *w == what)?;
    p.get(have as usize).copied()
}

#[derive(Serialize, Deserialize, Default, Clone, Copy)]
pub struct Upgrades {
    /// Ginger (1), elaichi (2) after masala.
    pub recipes: u32,
    /// Rusk, samosa, bun maska, pakora after biscuits.
    pub snacks: u32,
    /// A bigger pan: more glasses at once.
    pub pan: u32,
    /// A better stove: a faster boil and a wider perfect window.
    pub stove: u32,
    /// Clay kulhad cups.
    pub kulhad: u32,
    /// More benches: more customers a day.
    pub bench: u32,
    /// Lights, a radio, plants: people wait longer and tip more.
    pub decor: u32,
}

impl Upgrades {
    fn get(&self, w: &str) -> Option<u32> {
        Some(match w {
            "recipes" => self.recipes,
            "snacks" => self.snacks,
            "pan" => self.pan,
            "stove" => self.stove,
            "kulhad" => self.kulhad,
            "bench" => self.bench,
            "decor" => self.decor,
            _ => return None,
        })
    }
    fn bump(&mut self, w: &str) {
        match w {
            "recipes" => self.recipes += 1,
            "snacks" => self.snacks += 1,
            "pan" => self.pan += 1,
            "stove" => self.stove += 1,
            "kulhad" => self.kulhad += 1,
            "bench" => self.bench += 1,
            "decor" => self.decor += 1,
            _ => {}
        }
    }
}

#[derive(Serialize, Deserialize, Default)]
pub struct Save {
    pub version: u32,
    pub day: u32,
    pub coins: u32,
    pub hearts: u32,
    pub served: u32,
    pub up: Upgrades,
    /// Spots bought (indexes into SPOTS); the stall stands at `spot`.
    pub spots: Vec<u32>,
    pub spot: u32,
    /// How far each regular's story has gone.
    pub stories: Vec<(String, u32)>,
    pub best_day: u32,
    pub last_pay: u32,
    pub doubled: bool,
    pub daily_last: i32,
    pub daily_streak: u32,
}

impl Save {
    pub fn story(&self, id: &str) -> u32 {
        self.stories.iter().find(|(x, _)| x == id).map(|(_, n)| *n).unwrap_or(0)
    }
    fn bump_story(&mut self, id: &str) -> u32 {
        match self.stories.iter_mut().find(|(x, _)| x == id) {
            Some(e) => {
                e.1 += 1;
                e.1
            }
            None => {
                self.stories.push((id.into(), 1));
                1
            }
        }
    }
}

pub struct Game {
    pub save: Save,
    dirty: bool,
    day: Option<Day>,
    results: Vec<Option<Judged>>,
    daily: Option<i32>,
}

impl Game {
    pub fn load(json: Option<&str>) -> Game {
        let mut save: Save = json.and_then(|j| serde_json::from_str(j).ok()).unwrap_or_default();
        save.version = 1;
        if save.day == 0 {
            save.day = 1;
        }
        if save.spots.is_empty() {
            save.spots = vec![0];
        }
        Game { save, dirty: false, day: None, results: vec![], daily: None }
    }

    pub fn to_json(&self) -> String {
        serde_json::to_string(&self.save).unwrap()
    }

    pub fn take_dirty(&mut self) -> bool {
        std::mem::take(&mut self.dirty)
    }

    fn tip_rate(&self) -> f64 {
        let spot = self.save.spot as f64;
        1.0 + spot * 0.25 + self.save.up.decor as f64 * 0.15
    }

    fn state(&self) -> Value {
        let s = &self.save;
        let ups: Vec<Value> = UPGRADES
            .iter()
            .map(|(w, p)| {
                let have = s.up.get(w).unwrap_or(0);
                json!({"what": w, "have": have, "max": p.len(), "price": price(w, have)})
            })
            .collect();
        let spots: Vec<Value> = SPOTS
            .iter()
            .enumerate()
            .map(|(i, (id, name, cost, stars, about))| {
                json!({"i": i, "id": id, "name": name, "cost": cost, "hearts": stars * 3, "about": about,
                    "owned": s.spots.contains(&(i as u32)), "here": s.spot as usize == i,
                    "regulars": REGULARS.iter().filter(|r| r.spot == *id).map(|r| json!({"id": r.id, "name": r.name, "who": r.who, "beat": s.story(r.id), "beats": r.story.len()})).collect::<Vec<_>>()})
            })
            .collect();
        json!({
            "day": s.day, "coins": s.coins, "hearts": s.hearts, "served": s.served, "upgrades": ups, "spots": spots,
            "spot": s.spot, "bestDay": s.best_day, "canDouble": s.last_pay > 0 && !s.doubled, "dailyLast": s.daily_last, "dailyStreak": s.daily_streak,
        })
    }

    pub fn dispatch(&mut self, cmd: &str, args: &Value) -> Result<Value, String> {
        match cmd {
            "state" => Ok(self.state()),
            "start" => {
                let daily = args["daily"].as_i64().map(|d| d as i32);
                let d = Day::make(self.save.day, self.save.spot as usize, &self.save, daily);
                self.results = vec![None; d.customers.len()];
                self.daily = daily;
                let out = serde_json::to_value(&d).unwrap();
                self.day = Some(d);
                Ok(out)
            }
            "serve" => {
                let rate = self.tip_rate();
                let d = self.day.as_ref().ok_or("The stall is closed")?;
                let i = args["i"].as_u64().ok_or("Who?")? as usize;
                let c = d.customers.get(i).ok_or("Nobody there")?;
                if self.results[i].is_some() {
                    return Err("Already served".into());
                }
                let b: Brew = serde_json::from_value(args["brew"].clone()).map_err(|e| format!("Bad brew: {e}"))?;
                let j = judge(&c.order, &b, rate);
                let mut beat = None;
                if let Some(rid) = &c.regular {
                    if j.hearts >= 2 {
                        let n = self.save.bump_story(rid);
                        let rg = regular(rid).unwrap();
                        beat = Some(json!({"id": rid, "n": n, "of": rg.story.len()}));
                        self.dirty = true;
                    }
                }
                self.results[i] = Some(j.clone());
                Ok(json!({"judged": j, "beat": beat}))
            }
            "left" => {
                // gave up waiting
                let i = args["i"].as_u64().ok_or("Who?")? as usize;
                if self.results.get(i).map(|x| x.is_none()) == Some(true) {
                    self.results[i] = Some(Judged { hearts: 0, pay: 0, tip: 0, off: vec!["left".into()], boil: String::new() });
                }
                Ok(json!(true))
            }
            "close" => {
                let d = self.day.take().ok_or("The stall is closed")?;
                let rs: Vec<Judged> = self.results.drain(..).map(|r| r.unwrap_or(Judged { off: vec!["left".into()], ..Default::default() })).collect();
                let hearts: u32 = rs.iter().map(|j| j.hearts).sum();
                let pay: u32 = rs.iter().map(|j| j.pay + j.tip).sum();
                let tips: u32 = rs.iter().map(|j| j.tip).sum();
                let served = rs.iter().filter(|j| !j.off.iter().any(|o| o == "left")).count() as u32;
                let left = rs.len() as u32 - served;
                let s = &mut self.save;
                s.coins += pay;
                s.hearts += hearts;
                s.served += served;
                s.last_pay = pay;
                s.doubled = false;
                s.best_day = s.best_day.max(pay);
                let mut streak = s.daily_streak;
                if let Some(t) = self.daily.take() {
                    if s.daily_last != t || s.daily_streak == 0 {
                        streak = if s.daily_last == t - 1 { s.daily_streak + 1 } else { 1 };
                        s.daily_streak = streak;
                        s.daily_last = t;
                    }
                } else {
                    s.day += 1;
                }
                self.dirty = true;
                let max = d.customers.len() as u32 * 3;
                Ok(json!({"pay": pay, "tips": tips, "hearts": hearts, "maxHearts": max, "served": served, "left": left, "streak": streak, "state": self.state()}))
            }
            "double" => {
                let s = &mut self.save;
                if s.last_pay == 0 || s.doubled {
                    return Err("Nothing to double".into());
                }
                s.coins += s.last_pay;
                s.doubled = true;
                self.dirty = true;
                Ok(self.state())
            }
            "buy" => {
                let w = args["what"].as_str().ok_or("Buy what?")?;
                let have = self.save.up.get(w).ok_or("No such upgrade")?;
                let p = price(w, have).ok_or("Already the best")?;
                if self.save.coins < p {
                    return Err("Not enough coins".into());
                }
                self.save.coins -= p;
                self.save.up.bump(w);
                self.dirty = true;
                Ok(self.state())
            }
            "move" => {
                // buy a spot (if needed) and move the stall there
                let i = args["i"].as_u64().ok_or("Where?")? as usize;
                let (_, _, cost, stars, _) = *SPOTS.get(i).ok_or("No such place")?;
                let s = &mut self.save;
                if !s.spots.contains(&(i as u32)) {
                    if s.hearts < stars * 3 {
                        return Err(format!("You need {} hearts to set up here", stars * 3));
                    }
                    if s.coins < cost {
                        return Err("Not enough coins".into());
                    }
                    s.coins -= cost;
                    s.spots.push(i as u32);
                }
                s.spot = i as u32;
                self.dirty = true;
                Ok(self.state())
            }
            "story" => {
                // the regulars' stories so far, for the scrapbook
                let s = &self.save;
                Ok(json!(REGULARS
                    .iter()
                    .map(|r| {
                        let n = s.story(r.id) as usize;
                        let (sp, sugar, leaves, snack) = r.usual;
                        json!({"id": r.id, "name": r.name, "who": r.who, "spot": r.spot, "spotName": SPOTS[spot_index(r.spot).unwrap_or(0)].1,
                            "beats": r.story.iter().take(n).collect::<Vec<_>>(), "of": r.story.len(),
                            "usual": if n > 0 { json!({"spice": sp, "sugar": sugar, "leaves": leaves, "snack": snack}) } else { Value::Null }})
                    })
                    .collect::<Vec<_>>()))
            }
            "reset" => {
                self.save = Save::default();
                self.save.day = 1;
                self.save.version = 1;
                self.save.spots = vec![0];
                self.day = None;
                self.dirty = true;
                Ok(self.state())
            }
            _ => Err(format!("Unknown command {cmd}")),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn perfect(o: &Order) -> Brew {
        Brew { spice: o.spice.clone(), sugar: o.sugar, leaves: o.leaves, cups: o.cups, kulhad: o.kulhad, snacks: o.snacks.clone(), boil: 0.95, waited: 0.1 }
    }

    #[test]
    fn judging_brews() {
        let o = Order { spice: "masala".into(), sugar: 2, leaves: 1, cups: 1, kulhad: false, snacks: vec!["biscuit".into()] };
        let j = judge(&o, &perfect(&o), 1.0);
        assert_eq!(j.hearts, 3);
        assert!(j.off.is_empty());
        assert_eq!(j.pay, 20);
        assert!(j.tip > 0);
        let mut b = perfect(&o);
        b.sugar = 0;
        b.boil = 1.3;
        let j = judge(&o, &b, 1.0);
        assert!(j.hearts <= 1, "{:?}", j);
        assert!(j.off.contains(&"sugar".to_string()) && j.off.contains(&"boil_over".to_string()));
        let mut b = perfect(&o);
        b.spice = "ginger".into();
        assert_eq!(judge(&o, &b, 1.0).hearts, 2);
        assert_eq!(boil_word(0.3), "raw");
        assert_eq!(boil_word(1.0), "perfect");
    }

    #[test]
    fn days_only_ask_for_what_the_stall_has() {
        let mut s = Save::default();
        s.day = 1;
        s.spots = vec![0];
        for n in 1..12 {
            for spot in 0..SPOTS.len() {
                let d = Day::make(n, spot, &s, None);
                assert!(d.customers.len() >= 7);
                for c in &d.customers {
                    assert!(d.spices.contains(&c.order.spice), "{n} {spot} {:?}", c.order);
                    assert!(c.order.snacks.iter().all(|x| d.snacks.contains(x)));
                    assert!(!c.order.kulhad);
                    assert!(c.order.cups <= d.cups_max);
                    assert!(c.patience > 20.0);
                    if let Some(r) = &c.regular {
                        assert_eq!(regular(r).unwrap().spot, SPOTS[spot].0);
                    }
                }
                // arrivals are in order
                assert!(d.customers.windows(2).all(|w| w[0].at < w[1].at));
            }
        }
        // the first day at the lane always brings one regular
        let d = Day::make(1, 0, &s, None);
        assert_eq!(d.customers.iter().filter(|c| c.regular.is_some()).count(), 1);
    }

    #[test]
    fn a_good_day_tells_stories_and_pays() {
        let mut g = Game::load(None);
        let d = g.dispatch("start", &json!({})).unwrap();
        let n = d["customers"].as_array().unwrap().len();
        let mut beats = 0;
        for i in 0..n {
            let o: Order = serde_json::from_value(d["customers"][i]["order"].clone()).unwrap();
            let r = g.dispatch("serve", &json!({"i": i, "brew": {"spice": o.spice, "sugar": o.sugar, "leaves": o.leaves, "cups": o.cups, "kulhad": o.kulhad, "snacks": o.snacks, "boil": 0.95, "waited": 0.2}})).unwrap();
            assert_eq!(r["judged"]["hearts"], 3);
            if !r["beat"].is_null() {
                beats += 1;
            }
        }
        assert_eq!(beats, 1);
        let c = g.dispatch("close", &json!({})).unwrap();
        assert_eq!(c["hearts"].as_u64().unwrap() as usize, n * 3);
        assert!(c["pay"].as_u64().unwrap() > 100);
        assert_eq!(g.save.day, 2);
        assert_eq!(g.save.stories.len(), 1);
        // the next visit brings the next beat of that regular's story
        let d2 = g.dispatch("start", &json!({})).unwrap();
        let who = &g.save.stories[0].0;
        if let Some(c) = d2["customers"].as_array().unwrap().iter().find(|c| c["regular"] == json!(who)) {
            assert_eq!(c["line"].as_str().unwrap(), regular(who).unwrap().story[1]);
        }
    }

    #[test]
    fn spots_and_upgrades() {
        let mut g = Game::load(None);
        assert!(g.dispatch("move", &json!({"i": 1})).is_err());
        g.save.hearts = 100;
        g.save.coins = 1000;
        g.dispatch("move", &json!({"i": 1})).unwrap();
        assert_eq!(g.save.spot, 1);
        assert_eq!(g.save.coins, 600);
        g.dispatch("move", &json!({"i": 0})).unwrap();
        assert_eq!(g.save.coins, 600);
        g.dispatch("buy", &json!({"what": "recipes"})).unwrap();
        let d = Day::make(3, 0, &g.save, None);
        assert!(d.spices.contains(&"ginger".to_string()));
        g.save.coins = 5000;
        g.dispatch("buy", &json!({"what": "kulhad"})).unwrap();
        assert!(g.dispatch("buy", &json!({"what": "kulhad"})).is_err());
        let j = g.to_json();
        assert_eq!(Game::load(Some(&j)).save.spot, 0);
    }

    #[test]
    fn walk_outs_and_daily() {
        let mut g = Game::load(None);
        g.dispatch("start", &json!({"daily": 30})).unwrap();
        g.dispatch("left", &json!({"i": 0})).unwrap();
        let c = g.dispatch("close", &json!({})).unwrap();
        assert_eq!(c["served"], 0);
        assert_eq!(c["streak"], 1);
        assert_eq!(g.save.day, 1, "a daily doesn't move the days on");
    }
}
