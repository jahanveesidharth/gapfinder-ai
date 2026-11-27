export interface SampleMaterialSeed {
  type: "syllabus" | "notes" | "past_paper";
  title: string;
  rawText: string;
}

export const SAMPLE_CLASS10_BIOLOGY_MATERIALS: SampleMaterialSeed[] = [
  {
    type: "syllabus",
    title: "Class 10 Biology Syllabus (NCERT Unit II)",
    rawText: `[Page 1]
# Class 10 Biology — Unit II: World of Living

## 1. Life Processes
- Nutrition: Autotrophic nutrition and photosynthesis (site of photosynthesis, role of chlorophyll, light-dependent reaction in thylakoids, Calvin cycle in stroma, stomata and guard cells); Heterotrophic nutrition (holozoic nutrition in Amoeba and human digestive system).
- Respiration: Aerobic and anaerobic respiration, breakdown of glucose by various pathways (glycolysis in cytoplasm, pyruvate breakdown in mitochondria, lactic acid and ethanol pathways), human respiratory system and alveoli gas exchange.
- Transportation: Human heart structure, double circulation, blood vessels (arteries, veins, capillaries), lymph, and transport of water and food in plants (xylem transpiration pull and phloem translocation).
- Excretion: Human excretory system, nephron structure and urine formation (ultrafiltration, selective reabsorption), excretion in plants.

## 2. Control and Coordination
- Nervous System in Animals: Structure of a neuron (dendrite, cell body, axon, synapse), reflex action and reflex arc, parts of the human brain (forebrain, midbrain, hindbrain — cerebellum, pons, medulla).
- Coordination in Plants: Tropic movements (phototropism, geotropism, hydrotropism, chemotropism) and plant hormones (auxins, gibberellins, cytokinins, abscisic acid).
- Endocrine System: Human endocrine glands and hormones (thyroxine, growth hormone, insulin, adrenaline, feedback mechanism).`,
  },
  {
    type: "notes",
    title: "Chapter 1: Life Processes",
    rawText: `[Page 1]
# Chapter 1: Life Processes

Living organisms carry out essential maintenance processes—nutrition, respiration, transportation, and excretion—even when they are not physically active. These integrated activities are collectively called life processes and require a continuous supply of energy obtained from food.

## 1.1 Autotrophic Nutrition and Photosynthesis
Autotrophs such as green plants and certain bacteria synthesize organic carbohydrates from simple inorganic raw materials—carbon dioxide and water—in the presence of sunlight and chlorophyll. The overall balanced chemical equation for photosynthesis is:
6CO2 + 12H2O --(Sunlight, Chlorophyll)--> C6H12O6 + 6O2 + 6H2O.

### Site of Photosynthesis: Chloroplast Anatomy
In green leaves, photosynthesis takes place inside specialized cell organelles called chloroplasts, predominantly within mesophyll cells. A chloroplast has a double-membrane envelope enclosing a fluid-filled matrix called the stroma and an internal system of flattened membranous sacs called thylakoids stacked into grana. Chlorophyll molecules are embedded in the thylakoid membranes, where they absorb light energy primarily in the blue and red wavelengths of the visible spectrum.

[Page 2]
### Light-Dependent Reaction (Thylakoid Membranes)
The first stage of photosynthesis occurs in the thylakoid membranes of the grana and strictly requires light. When chlorophyll absorbs photons, electrons become excited and drive two key events:
1. Photolysis of water: Water molecules split into hydrogen ions (protons), electrons, and molecular oxygen (O2), which is released as a byproduct through stomata.
2. Energy capture: Light energy is converted into chemical energy in the form of ATP (adenosine triphosphate) and NADPH (reduced nicotinamide adenine dinucleotide phosphate).

### Calvin Cycle / Light-Independent Reaction (Stroma)
The second stage takes place in the stroma of the chloroplast and does not directly require light, though it depends on the ATP and NADPH generated during the light reaction. Using ATP and NADPH, carbon dioxide (CO2) is enzymatically fixed and reduced into glucose (C6H12O6) via the Calvin cycle. Plants store excess glucose primarily as insoluble starch in leaves and storage organs.

### Stomata and Gas Exchange
Stomata are microscopic pores mainly on the lower epidermis of leaves, each flanked by a pair of bean-shaped guard cells. Carbon dioxide enters the leaf and oxygen exits through stomata by diffusion. Guard cells regulate stomatal opening and closing by changing their turgor pressure: when water flows into guard cells, they swell and curve outward to open the pore; when they lose water, they shrink and close the pore, conserving water during dry conditions.

[Page 3]
## 1.2 Heterotrophic Nutrition and Human Digestion
In holozoic nutrition, organisms ingest complex solid food and break it down enzymatically. Amoeba engulfs food particles using temporary finger-like extensions called pseudopodia, forming a food vacuole where digestive enzymes act.
In humans, digestion begins in the mouth, where salivary amylase breaks starch into maltose. Peristaltic contractions push food down the oesophagus into the stomach. Gastric glands secrete hydrochloric acid (creating an acidic medium that activates pepsin and kills microbes), pepsin (which digests proteins), and mucus (which protects the stomach lining).
The small intestine is the primary site of complete digestion and absorption. Bile juice from the liver emulsifies large fat globules into smaller droplets and makes chyme alkaline for pancreatic enzymes: trypsin digests proteins, and lipase breaks down emulsified fats. Intestinal villi—finger-like projections richly supplied with blood vessels—dramatically increase surface area for nutrient absorption.

[Page 4]
## 1.3 Respiration in Organisms
Cellular respiration oxidizes glucose to release usable energy stored as ATP. In all cells, the first step occurs in the cytoplasm and breaks 6-carbon glucose into two 3-carbon pyruvate molecules (glycolysis).
- Aerobic respiration: In the presence of oxygen inside mitochondria, pyruvate is completely oxidized into carbon dioxide, water, and a large yield of ATP (around 36–38 ATP per glucose).
- Anaerobic respiration: In yeast during fermentation, pyruvate converts into ethanol, carbon dioxide, and a small amount of ATP (2 ATP). In human skeletal muscle cells during vigorous exercise when oxygen is scarce, pyruvate converts into lactic acid, causing muscle cramps.

In humans, inhaled air travels through the nostrils, pharynx, larynx, trachea (supported by C-shaped rings of cartilage to prevent collapse), bronchi, and bronchioles into balloon-like alveoli. Alveoli provide a thin, moist, richly vascularized surface for diffusion of O2 into blood haemoglobin and CO2 out into exhaled air.

[Page 5]
## 1.4 Transportation in Humans and Plants
The human heart has four chambers—two upper atria and two lower ventricles—preventing oxygen-rich and oxygen-poor blood from mixing. Deoxygenated blood enters the right atrium via vena cavae, moves to the right ventricle, and is pumped to the lungs via the pulmonary artery. Oxygenated blood returns to the left atrium via pulmonary veins, enters the left ventricle (which has the thickest muscular wall to pump blood at high pressure), and exits via the aorta to the body. Because blood passes through the heart twice per complete circuit, humans exhibit double circulation. Arteries carry blood away from the heart under high pressure with thick elastic walls; veins have thinner walls and valves to prevent backflow; capillaries are one-cell-thick vessels enabling nutrient and gas exchange.

In plants, xylem vessels and tracheids transport water and dissolved minerals unidirectionally from roots to shoots, driven by root pressure at night and transpiration pull during the day. Phloem sieve tubes and companion cells perform bidirectional translocation of sugars and amino acids from leaves to growing or storage regions using ATP.

[Page 6]
## 1.5 Excretion in Humans and Plants
Excretion removes metabolic nitrogenous wastes such as urea. The human excretory system consists of a pair of kidneys, ureters, a urinary bladder, and a urethra. Each kidney contains over a million functional filtration units called nephrons. A nephron comprises Bowman's capsule enclosing a capillary tuft (glomerulus), followed by a tubular duct and collecting duct. Under blood pressure, ultrafiltration pushes water, glucose, amino acids, salts, and urea into Bowman's capsule. As the filtrate flows along the tubule, useful substances—glucose, amino acids, salts, and a major amount of water—are selectively reabsorbed into surrounding capillaries, leaving concentrated urine to pass into the bladder.`,
  },
  {
    type: "notes",
    title: "Chapter 2: Control and Coordination",
    rawText: `[Page 1]
# Chapter 2: Control and Coordination

Multicellular organisms require fast and precise communication systems to respond appropriately to environmental stimuli and maintain internal balance. In animals, this is achieved through the combined action of the nervous system and the endocrine (hormonal) system.

## 2.1 Structure of a Neuron and Impulse Transmission
The neuron (nerve cell) is the structural and functional unit of the nervous system. It consists of three main regions:
- Dendrites: Branched projections that receive chemical or sensory signals from receptors or adjacent neurons and convert them into electrical impulses.
- Cell body (Cyton): Contains the nucleus and cytoplasm; integrates incoming impulses.
- Axon: A long fibre that conducts the electrical impulse away from the cell body toward axon terminals.

Between the axon terminal of one neuron and the dendrite of the next lies a microscopic gap called a synapse. When an electrical impulse reaches the axon terminal, it triggers the release of chemical neurotransmitters that diffuse across the synapse and initiate a new electrical impulse in the next neuron, ensuring unidirectional transmission.

[Page 2]
## 2.2 Reflex Action and the Human Brain
A reflex action is a sudden, involuntary, automatic response to a harmful stimulus—such as withdrawing a hand from a hot plate—before conscious thought occurs. The neural pathway followed is the reflex arc:
Receptor (skin) -> Sensory neuron -> Spinal cord (relay neuron / interneuron) -> Motor neuron -> Effector (muscle).
Reflex arcs are wired in the spinal cord for speed, though sensory information also continues upward to the brain for awareness.

The human brain, protected inside the bony cranium and surrounded by cerebrospinal fluid, has three major regions:
- Forebrain: Includes the cerebrum, the main thinking part of the brain. Distinct lobes process sensory inputs (vision, hearing, smell), memory, reasoning, and voluntary muscle movements.
- Midbrain: Relays visual and auditory reflexes and coordinates head/eye orientation.
- Hindbrain: Comprises the pons (relays signals and helps regulate breathing), the medulla oblongata (controls involuntary vital activities such as blood pressure, salivation, heartbeat, and vomiting), and the cerebellum (coordinates posture, balance, and precision of voluntary movements such as riding a bicycle).

[Page 3]
## 2.3 Coordination in Plants: Tropisms and Plant Hormones
Unlike animals, plants lack a nervous system and muscles; instead, they coordinate responses using electrical-chemical signals and plant hormones (phytohormones).
- Directional growth movements (tropisms): Phototropism is growth toward light (shoots are positively phototropic); geotropism is response to gravity (roots are positively geotropic, shoots are negatively geotropic); hydrotropism is root growth toward moisture; chemotropism is growth toward chemical cues (such as pollen tube growth toward the ovule).
- Non-directional rapid movement: Touch-me-not (Mimosa pudica) folds its leaves rapidly when touched by changing water content (turgor) in specialized cells at the leaf base.

Major plant hormones regulate growth and development:
- Auxins: Synthesized at shoot tips; diffuse toward the shaded side of a stem, stimulating cell elongation there and causing the shoot to bend toward light.
- Gibberellins: Promote stem elongation and seed germination.
- Cytokinins: Stimulate rapid cell division, especially in fruits and seeds.
- Abscisic Acid (ABA): Acts as a growth inhibitor; promotes seed dormancy and triggers wilting and stomatal closure during drought stress.

[Page 4]
## 2.4 Endocrine System and Feedback Mechanisms
Hormones are chemical messengers secreted directly into the bloodstream by ductless endocrine glands to act on distant target organs. Unlike fast nerve impulses, hormonal responses are slower but longer-lasting and widespread.
- Pituitary gland: Secretes growth hormone (GH), which regulates body growth; deficiency in childhood causes dwarfism, while excess causes gigantism.
- Thyroid gland: Requires dietary iodine to synthesize thyroxine, which regulates carbohydrate, protein, and fat metabolism. Iodine deficiency leads to goitre (swollen neck).
- Pancreas: Secretes insulin, which lowers blood glucose levels by promoting cellular uptake and glycogen storage. Insufficient insulin causes diabetes mellitus. Regulation follows a negative feedback mechanism: rising blood sugar stimulates pancreatic cells to secrete more insulin; as blood sugar returns to normal, insulin secretion decreases.
- Adrenal glands: Secrete adrenaline directly into blood during fear, stress, or emergency ("fight or flight"), increasing heart rate, breathing rate, and blood flow to skeletal muscles while diverting blood away from digestion.`,
  },
  {
    type: "past_paper",
    title: "Class 10 Biology Past Board Questions (2021-2025)",
    rawText: `[Page 1]
1. State the exact location within the chloroplast where the light-dependent reaction and the Calvin cycle occur, and list the two energy-carrier molecules produced during the light reaction.
2. Explain how guard cells regulate the opening and closing of stomatal pores during photosynthesis.
3. Why do muscle cells produce lactic acid during vigorous exercise, and how does this pathway differ from aerobic respiration in mitochondria?
4. Draw or trace the path of double circulation in the human heart and explain why the left ventricle has a thicker muscular wall than the right ventricle.
5. Compare xylem and phloem transport in plants in terms of direction of flow, driving mechanism, and ATP requirement.
6. Describe the two main steps of urine formation in a nephron: ultrafiltration in Bowman's capsule and selective reabsorption in the renal tubule.
7. Trace the sequence of components in a reflex arc when a person touches a hot object, and explain the role of a synapse in impulse transmission.
8. Name the part of the hindbrain responsible for maintaining body posture and balance, and the part that controls involuntary actions like blood pressure and salivation.
9. How does auxin cause a plant stem to bend toward unilateral sunlight? Mention one growth-inhibiting plant hormone and its effect.
10. Explain how the pancreas regulates blood sugar through a feedback mechanism, and name the emergency hormone secreted by the adrenal glands.`,
  },
];
