# Review edits to the third piece of Iran Part 2 (lines found by their text, since a chapter was rewritten).
# Usage: python iran-part2-3.py <in.json> <out.json>
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import review

FIX = {
 "فتحَ حزبُ اللهِ الجبهةَ الجنوبيةَ في لبنان": (
  "في الثامنِ من أكتوبر ألفين وثلاثةٍ وعشرين، فتحَ حزبُ اللهِ الجبهةَ الجنوبيةَ في لبنان.",
  "فِي الثَّامِنِ مِنْ أُكْتُوبَرَ أَلْفَيْنِ وَثَلَاثَةٍ وَعِشْرِينَ، فَتَحَ حِزْبُ اللَّهِ الْجَبْهَةَ الْجَنُوبِيَّةَ فِي لُبْنَانَ."),
 "استولوا على السفينةِ": (
  "في التاسعَ عشرَ من نوفمبر، استولوا على السفينةِ «غالاكسي ليدر».",
  "فِي التَّاسِعَ عَشَرَ مِنْ نُوفَمْبَرَ، اسْتَوْلَوْا عَلَى السَّفِينَةِ «غَالَاكْسِي لِيدَر»."),
 "حتى كادَ ميناؤها يتوقفُ": (
  "حتى كادَ ميناؤها يتوقفُ، وأعلنَ إفلاسَه في يوليو ألفين وأربعةٍ وعشرين.",
  "حَتَّى كَادَ مِينَاؤُهَا يَتَوَقَّفُ، وَأَعْلَنَ إِفْلَاسَهُ فِي يُولْيُو أَلْفَيْنِ وَأَرْبَعَةٍ وَعِشْرِينَ."),
 "وغرقتْ سفنٌ": (
  "وغرقتْ سفنٌ، مثلُ «روبيمار» في مارس ألفين وأربعةٍ وعشرين.",
  "وَغَرِقَتْ سُفُنٌ، مِثْلُ «رُوبِيمَار» فِي مَارِسَ أَلْفَيْنِ وَأَرْبَعَةٍ وَعِشْرِينَ."),
 "أصابتْ مسيّرةٌ يمنيةٌ قلبَ": (
  "وفي التاسعَ عشرَ من يوليو ألفين وأربعةٍ وعشرين، أصابتْ مسيّرةٌ يمنيةٌ قلبَ تلِّ أبيب.",
  "وَفِي التَّاسِعَ عَشَرَ مِنْ يُولْيُو أَلْفَيْنِ وَأَرْبَعَةٍ وَعِشْرِينَ، أَصَابَتْ مُسَيَّرَةٌ يَمَنِيَّةٌ قَلْبَ تَلِّ أَبِيب."),
 "سقطَ صاروخٌ قربَ مطارِ": (
  "وفي مايو ألفين وخمسةٍ وعشرين، سقطَ صاروخٌ قربَ مطارِ بن غوريون... فعلّقتْ شركاتُ الطيرانِ رحلاتِها.",
  "وَفِي مَايُو أَلْفَيْنِ وَخَمْسَةٍ وَعِشْرِينَ، سَقَطَ صَارُوخٌ قُرْبَ مَطَارِ بِن غُورِيُون... فَعَلَّقَتْ شَرِكَاتُ الطَّيَرَانِ رِحْلَاتِهَا."),
 "ضربتْ المقاومةُ الإسلاميةُ": (
  "وفي العراق، ضربتِ المقاومةُ الإسلاميةُ قواعدَ أمريكيةً وأهدافًا في إسرائيل.",
  "وَفِي الْعِرَاقِ، ضَرَبَتِ الْمُقَاوَمَةُ الْإِسْلَامِيَّةُ قَوَاعِدَ أَمْرِيكِيَّةً وَأَهْدَافًا فِي إِسْرَائِيلَ."),
 "وبدأتْ من بيروت": (
  "لكنَّ الحربَ الكبرى كانتْ لا تزالُ تقتربُ.",
  "لَكِنَّ الْحَرْبَ الْكُبْرَى كَانَتْ لَا تَزَالُ تَقْتَرِبُ."),
 "حفلِ تنصيبِ بزشكيان": (
  "في الحادي والثلاثين من يوليو ألفين وأربعةٍ وعشرين، بعدَ ساعاتٍ من حفلِ تنصيبِ بزشكيان، دوّى انفجارٌ في طهران.",
  "فِي الْحَادِي وَالثَّلَاثِينَ مِنْ يُولْيُو أَلْفَيْنِ وَأَرْبَعَةٍ وَعِشْرِينَ، بَعْدَ سَاعَاتٍ مِنْ حَفْلِ تَنْصِيبِ بِزِشْكِيَان، دَوَّى انْفِجَارٌ فِي طَهْرَانَ."),
 "وبيروتُ تهتزُّ بضربةٍ": (
  "ثم جاءَ السابعُ والعشرونَ من سبتمبر ألفين وأربعةٍ وعشرين، وبيروتُ تهتزُّ بضربةٍ هائلةٍ على الضاحية.",
  "ثُمَّ جَاءَ السَّابِعُ وَالْعِشْرُونَ مِنْ سِبْتَمْبَرَ أَلْفَيْنِ وَأَرْبَعَةٍ وَعِشْرِينَ، وَبَيْرُوتُ تَهْتَزُّ بِضَرْبَةٍ هَائِلَةٍ عَلَى الضَّاحِيَةِ."),
 "اغتيلَ السيد عباس الموسوي": (
  "وفي فبراير عامَ ألفٍ وتسعِمئةٍ واثنين وتسعين، اغتيلَ السيد عباس الموسوي، فصارَ أمينًا عامًّا.",
  "وَفِي فِبْرَايِرَ عَامَ أَلْفٍ وَتِسْعِمِئَةٍ وَاثْنَيْنِ وَتِسْعِينَ، اغْتِيلَ السَّيِّدُ عَبَّاسُ الْمُوسَوِيُّ، فَصَارَ أَمِينًا عَامًّا."),
 "وتحرّرَ الجنوبُ من الاحتلال": (
  "ثم جاءَ الخامسُ والعشرونَ من مايو ألفين، وتحرّرَ الجنوبُ من الاحتلال.",
  "ثُمَّ جَاءَ الْخَامِسُ وَالْعِشْرُونَ مِنْ مَايُو أَلْفَيْنِ، وَتَحَرَّرَ الْجَنُوبُ مِنَ الِاحْتِلَالِ."),
 "ثم حربُ الثلاثةِ والثلاثينَ يومًا": (
  "ثم حربُ الثلاثةِ والثلاثينَ يومًا عامَ ألفين وستة، فلم تنكسرِ المقاومة.",
  "ثُمَّ حَرْبُ الثَّلَاثَةِ وَالثَّلَاثِينَ يَوْمًا عَامَ أَلْفَيْنِ وَسِتَّةٍ، فَلَمْ تَنْكَسِرِ الْمُقَاوَمَةُ."),
 "قاتلَ يحيى السنوار في رفح": (
  "وفي السادسَ عشرَ من أكتوبر ألفين وأربعةٍ وعشرين، قاتلَ يحيى السنوار في رفح حتى النهاية.",
  "وَفِي السَّادِسَ عَشَرَ مِنْ أُكْتُوبَرَ أَلْفَيْنِ وَأَرْبَعَةٍ وَعِشْرِينَ، قَاتَلَ يَحْيَى السِّنْوَار فِي رَفَح حَتَّى النِّهَايَةِ."),
 "أنفقتْ أكثرَ من أربعةَ عشرَ مليونًا": (
  "ففي عامِ ألفين وأربعةٍ وعشرين أنفقتْ أكثرَ من أربعةَ عشرَ مليونَ دولار ضدَّ النائب جمال بومان.",
  "فَفِي عَامِ أَلْفَيْنِ وَأَرْبَعَةٍ وَعِشْرِينَ أَنْفَقَتْ أَكْثَرَ مِنْ أَرْبَعَةَ عَشَرَ مِلْيُونَ دُولَارٍ ضِدَّ النَّائِبِ جَمَال بُومَان."),
 "بتهمةِ الاتجارِ بقاصرات": (
  "اعتُقلَ عامَ ألفين وتسعةَ عشر بتهمةِ الاتجارِ بقاصرات، ثم وُجدَ ميتًا في زنزانتِه.",
  "اعْتُقِلَ عَامَ أَلْفَيْنِ وَتِسْعَةَ عَشَرَ بِتُهْمَةِ الِاتِّجَارِ بِقَاصِرَاتٍ، ثُمَّ وُجِدَ مَيِّتًا فِي زِنْزَانَتِهِ."),
 "وقّعَ مذكرةً تُعيدُ": (
  "وبعدَ أسابيعَ من عودتِه، في الرابعِ من فبراير ألفين وخمسةٍ وعشرين، وقّعَ مذكرةً تُعيدُ «الضغطَ الأقصى» على إيران.",
  "وَبَعْدَ أَسَابِيعَ مِنْ عَوْدَتِهِ، فِي الرَّابِعِ مِنْ فِبْرَايِرَ أَلْفَيْنِ وَخَمْسَةٍ وَعِشْرِينَ، وَقَّعَ مُذَكِّرَةً تُعِيدُ «الضَّغْطَ الْأَقْصَى» عَلَى إِيرَانَ."),
 "استيقظتْ طهرانُ على انفجاراتٍ": (
  "فجرَ الثالثِ عشرَ من يونيو ألفين وخمسةٍ وعشرين، استيقظتْ طهرانُ على انفجاراتٍ تهزُّ أحياءَها.",
  "فَجْرَ الثَّالِثَ عَشَرَ مِنْ يُونْيُو أَلْفَيْنِ وَخَمْسَةٍ وَعِشْرِينَ، اسْتَيْقَظَتْ طَهْرَانُ عَلَى انْفِجَارَاتٍ تَهُزُّ أَحْيَاءَهَا."),
 "أغلقَ تجّارُ بازارِ طهرانَ": (
  "في الثامنِ والعشرين من ديسمبر ألفين وخمسةٍ وعشرين، أغلقَ تجّارُ بازارِ طهرانَ دكاكينَهم.",
  "فِي الثَّامِنِ وَالْعِشْرِينَ مِنْ دِيسَمْبَرَ أَلْفَيْنِ وَخَمْسَةٍ وَعِشْرِينَ، أَغْلَقَ تُجَّارُ بَازَارِ طَهْرَانَ دَكَاكِينَهُمْ."),
 "وطهرانُ تستيقظُ صائمة": (
  "صباحَ السبتِ، الثامنِ والعشرين من فبراير ألفين وستةٍ وعشرين، في شهرِ رمضان... وطهرانُ صائمة.",
  "صَبَاحَ السَّبْتِ، الثَّامِنِ وَالْعِشْرِينَ مِنْ فِبْرَايِرَ أَلْفَيْنِ وَسِتَّةٍ وَعِشْرِينَ، فِي شَهْرِ رَمَضَانَ... وَطَهْرَانُ صَائِمَةٌ."),
 "ابنتُه الكبرى بُشرى": (
  "ومعه استُشهدتِ ابنتُه الكبرى بُشرى، وصهرُه مصباح باقري كني.",
  "وَمَعَهُ اسْتُشْهِدَتِ ابْنَتُهُ الْكُبْرَى بُشْرَى، وَصِهْرُهُ مِصْبَاح بَاقِرِي كَنِي."),
 "ماذا فعلتْ إيرانُ بعدَ الوداع": (
  "لكنّ إيرانَ لم تنتظرِ الوداعَ لتردّ.",
  "لَكِنَّ إِيرَانَ لَمْ تَنْتَظِرِ الْوَدَاعَ لِتَرُدَّ."),
 "تُعِدُّ ردَّها الأكبر": (
  "والحربُ التي أرادوها نهايةً لإيران... كانتْ لها نهايةٌ أخرى.",
  "وَالْحَرْبُ الَّتِي أَرَادُوهَا نِهَايَةً لِإِيرَانَ... كَانَتْ لَهَا نِهَايَةٌ أُخْرَى."),
 "خسرَ حزبُ ترامب مجلسَي": (
  "في نوفمبر ألفين وستةٍ وعشرين، خسرَ حزبُ ترامب مجلسَي الكونغرس معًا.",
  "فِي نُوفَمْبَرَ أَلْفَيْنِ وَسِتَّةٍ وَعِشْرِينَ، خَسِرَ حِزْبُ تْرَامْب مَجْلِسَيِ الْكُونْغْرِسِ مَعًا."),
 "سقطَ نتنياهو.": (
  "وفي العاشرِ من ديسمبر ألفين وستةٍ وعشرين، سقطَ نتنياهو.",
  "وَفِي الْعَاشِرِ مِنْ دِيسَمْبَرَ أَلْفَيْنِ وَسِتَّةٍ وَعِشْرِينَ، سَقَطَ نِتِنْيَاهُو."),
 "هذا ما سنعرفُه في الجزءِ التالي": (
  "فمَن يملكُ الآنَ ورقةَ الحسم؟",
  "فَمَنْ يَمْلِكُ الْآنَ وَرَقَةَ الْحَسْمِ؟"),
 "رحلتْ مع الإمام السيد علي الخامنئي": (
  "فالفتوى التي حرّمتِ القنبلةَ رحلتْ مع الإمام السيد علي الخامنئي قدّس سرّه.",
  "فَالْفَتْوَى الَّتِي حَرَّمَتِ الْقُنْبُلَةَ رَحَلَتْ مَعَ الْإِمَامِ السَّيِّدِ عَلِيٍّ الْخَامِنَئِيِّ قُدِّسَ سِرُّهُ."),
 "والاتفاقُ، وحاجّ قاسم": (
  "والاتفاقُ، والحاجُّ قاسم، والطوفان، والاستشهاد... حربٌ واحدةٌ بجبهاتٍ كثيرة.",
  "وَالِاتِّفَاقُ، وَالْحَاجُّ قَاسِم، وَالطُّوفَانُ، وَالِاسْتِشْهَادُ... حَرْبٌ وَاحِدَةٌ بِجَبَهَاتٍ كَثِيرَةٍ."),
 "هذا ما نعرفُه في الجزءِ التالي": (
  "ويبقى سؤالٌ أخير: مَن يقفُ مع إيرانَ في هذه الحرب؟",
  "وَيَبْقَى سُؤَالٌ أَخِيرٌ: مَنْ يَقِفُ مَعَ إِيرَانَ فِي هَذِهِ الْحَرْبِ؟"),
 "جزءٌ منَ الجوابِ يمتدُّ": (
  "الجوابُ يمتدُّ من البحرِ المتوسطِ إلى بابِ المندب.",
  "الْجَوَابُ يَمْتَدُّ مِنَ الْبَحْرِ الْمُتَوَسِّطِ إِلَى بَابِ الْمَنْدَبِ."),
 "أسخنُ جبهاتِها الآن": (
  "أمّا أسخنُ جبهاتِها الآن، ففي هذا الشهر، ديسمبر ألفين وستةٍ وعشرين.",
  "أَمَّا أَسْخَنُ جَبَهَاتِهَا الْآنَ، فَفِي هَذَا الشَّهْرِ، دِيسَمْبَرَ أَلْفَيْنِ وَسِتَّةٍ وَعِشْرِينَ."),
 "اشتركْ في القناة": (
  "اشتركْ في القناة، وانتظرِ الحلقةَ المقبلة.",
  "اشْتَرِكْ فِي الْقَنَاةِ، وَانْتَظِرِ الْحَلْقَةَ الْمُقْبِلَةَ."),
}

M = lambda region, hl, **kw: {"kind": "map", "region": region, "highlight": [{"country": k, "color": v} for k, v in hl], **kw}
MAPS = {
 "map-oct1": M("middle-east", [("Iran", "#2f7a4f"), ("Israel", "#2c5f8a")], arrows=[{"from": "Iran", "to": "Israel"}]),
 "map-june13": M("middle-east", [("Israel", "#2c5f8a"), ("Iran", "#2f7a4f")], arrows=[{"from": "Israel", "to": "Iran"}], cities=[{"name": "Tehran"}]),
 "map-wp4-israel": M("middle-east", [("Iran", "#2f7a4f"), ("Israel", "#2c5f8a")], arrows=[{"from": "Iran", "to": "Tel Aviv"}, {"from": "Iran", "to": "Haifa"}], cities=[{"name": "Tel Aviv"}, {"name": "Haifa"}]),
 "map-wp4-bases": M("middle-east", [("Iran", "#2f7a4f"), ("Bahrain", "#b3362c"), ("Kuwait", "#b3362c"), ("United Arab Emirates", "#b3362c"), ("Saudi Arabia", "#b3362c"), ("Jordan", "#b3362c"), ("Iraq", "#7a8a99")], arrows=[{"from": "Iran", "to": "Bahrain"}, {"from": "Iran", "to": "Kuwait"}, {"from": "Iran", "to": "United Arab Emirates"}, {"from": "Iran", "to": "Jordan"}], cities=[{"name": "Erbil"}]),
 "map-qatar-strike": M("gulf", [("Iran", "#2f7a4f"), ("Qatar", "#b3362c")], arrows=[{"from": "Iran", "to": "Qatar"}]),
 "map-protests": M("iran", [("Iran", "#c9a227")], cities=[{"name": "Tehran"}, {"name": "Mashhad"}, {"name": "Isfahan"}, {"name": "Shiraz"}, {"name": "Tabriz"}]),
 "map-resistance-all": M("middle-east", [("Iran", "#2f7a4f"), ("Iraq", "#7aa06a"), ("Syria", "#2c5f8a"), ("Lebanon", "#c9a227"), ("Yemen", "#2f7a4f"), ("Palestine", "#c9a227")], arrows=[{"from": "Iran", "to": "Lebanon"}, {"from": "Iran", "to": "Yemen"}]),
 "map-region-shake": M("middle-east", [("Iran", "#b3362c"), ("Israel", "#2c5f8a")]),
}
PLACES = {
 "lebanon-border-night": "The Lebanon–Israel border hills at night: a fence with watchtowers, flares in the sky over dark villages",
 "empty-settlement": "An abandoned northern Israeli border town: empty streets, closed shutters, a playground with no children, hills of Lebanon behind",
 "sanaa-rally": "Old Sanaa at dusk: tall mud-brick tower houses with white geometric trim, a wide square, flags on poles",
 "galaxy-deck": "The deck of a large car-carrier ship at sea under a grey sky, a helicopter landing pad, open water around",
 "red-sea-night": "The Red Sea at night: dark calm water, a distant cargo ship with lights, a streak of a rocket in the sky",
 "eilat-sirens": "Eilat by the Red Sea at night: hotels along the shore, an interception flash in the sky, the port cranes",
 "sinking-ship": "A cargo ship listing and sinking in a calm blue sea, an oil slick around it, mountains of the coast far away",
 "tel-aviv-skyline": "Tel Aviv skyline at night: glass towers by the Mediterranean beach, a column of smoke rising between buildings",
 "ben-gurion-tarmac": "Ben Gurion airport: empty tarmac with parked airliners, a terminal building, a plume of smoke beyond the runway",
 "resistance-iraq": "A launch site in the western Iraqi desert at night: a pickup truck with a rocket rack, sand dunes, stars",
 "iraq-base-night": "An American military base in the Iraqi desert at night: blast walls, hangars, a burning vehicle, searchlights",
 "beirut-skyline-sea": "Beirut from the sea at dusk: dense apartment towers on the hills, the corniche, mountains behind",
 "tehran-majlis": "The Iranian parliament building in Tehran: a modern pyramid-shaped hall with a plaza and flags, evening",
 "haniyeh-guesthouse": "A guarded government guesthouse in north Tehran at night: a villa among plane trees, one floor blown open, smoke",
 "east-beirut-1960": "A poor neighbourhood of East Beirut in the 1960s: narrow lanes, low concrete houses, laundry lines, a small grocery",
 "najaf-seminary": "A seminary courtyard in Najaf: brick arches, students' books on carpets, the golden dome of the shrine above the roofs",
 "hizb-1992": "A modest hall in the southern suburb of Beirut in 1992: rows of plastic chairs, a lectern, yellow banners on the wall",
 "funeral-hadi": "A cemetery of martyrs in South Lebanon: rows of graves with framed photos and yellow flags, hills at sunset",
 "liberation-road": "A road in South Lebanon on 25 May 2000: abandoned military outpost, open gate, families' cars lined up, green hills",
 "spider-web": "A large spider web glistening between two fence posts at dawn, a destroyed military tank behind it in the fields",
 "sports-city-funeral": "The Camille Chamoun sports stadium in Beirut filled with a vast crowd in black, yellow flags, a stage with a coffin draped in a flag",
 "rafah-house": "A ruined house in Rafah: a half-collapsed concrete room, an armchair covered in dust, a hole in the wall to a ruined street",
 "drone-view": "A ruined Gaza room seen from above through a drone camera: grainy black-and-white view, crosshair, rubble and a dusty armchair",
 "next-front": "The night sky over Tehran with stars, mountains of Alborz dark, a few lights of the city, a tense calm",
 "election-night": "An American election night hall: red balloons, a stage with podium, giant screens showing a map, confetti",
 "donor-dinner": "A luxurious charity dinner hall: round tables with white cloths, crystal glasses, a podium, golden light",
 "lobby-conference": "A huge conference hall in Washington: a stage with giant screens, thousands of empty seats, blue and white lights",
 "campaign-ads": "A wall of television screens showing political campaign ads, red and blue graphics, in a dark room",
 "primary-street": "A New York street during a primary election: campaign posters on lamp posts, a polling station sign",
 "files-room": "A dim archive room: metal shelves full of boxes and folders, one folder open on a table under a lamp",
 "manhattan-jail": "The Metropolitan Correctional Center in Manhattan: a grim concrete building with narrow windows, night",
 "private-jet": "A private jet parked on a runway at dusk, its stairs down, a lonely island airstrip with palm trees",
 "capitol-vote": "Inside the US House chamber: semicircle of seats, the speaker's rostrum, flags, a vote tally board",
 "signing-desk": "The Resolute desk in the Oval Office: a pen holder, a leather folder, flags behind, golden curtains",
 "sanctions-street": "A Tehran street in 2025: currency exchange board with soaring rates, closed shops, winter light",
 "tehran-dawn-strike": "Tehran at dawn: apartment blocks, a column of smoke rising from a destroyed building, the Alborz mountains",
 "commanders-room": "A military command room in Tehran: maps on the walls, a long table with chairs, a shattered window",
 "scientist-street": "A quiet north Tehran residential street at dawn: an apartment building with its top floors destroyed",
 "galilee-night-sky": "The sky over northern Israel at night: many bright missile trails and interception flashes above dark hills",
 "haifa-refinery": "The Bazan oil refinery in Haifa bay: tall towers and tanks, one tank burning with black smoke, Mount Carmel behind",
 "weizmann-campus": "The Weizmann Institute campus in Rehovot: modern lab buildings among lawns and palm trees, one building gutted",
 "b2-sky": "A B-2 stealth bomber silhouette flying over dark mountains at night, a thin moon",
 "al-udeid-night": "The Al Udeid air base in the Qatari desert at night: runways, hangars, a missile trail in the sky",
 "ceasefire-dawn": "Dawn over Tehran after the war: quiet skyline, smoke thinning, birds in a pink sky",
 "plot-room": "A dim intelligence operations room: screens with maps of Iran, a long table, papers, coffee cups",
 "street-night-fire": "A Tehran street at night: a burning car, scattered stones, closed shops with shutters down, smoke",
 "fox-studio": "A television news studio: anchor desk, big screens with a red banner, studio lights, empty chairs",
 "kurdish-border": "The mountainous Iran–Iraq Kurdish border: rugged ridges, a dirt track, a small checkpoint hut, snow on peaks",
 "creeping-shadow": "A long shadow creeping across a Tehran alley at dusk, closed doors, a single street lamp coming on",
 "ramadan-dawn-tehran": "Tehran at early morning in Ramadan: quiet streets, a mosque dome and minaret, a crescent moon fading in the sky",
 "citizen-street": "An ordinary Tehran residential street in the morning: plane trees, small shops opening, parked cars",
 "silence-ash": "Ash falling slowly through a beam of light in a ruined room, absolute stillness",
 "prayer-rug": "A simple prayer rug on a carpeted floor beside a small table with a Quran and prayer beads, soft window light",
 "leader-office": "A modest study with bookshelves full of religious books, a simple desk and a chair, a window to a courtyard",
 "unity-square": "A huge square in Tehran filled with a crowd in black holding flags, seen from above, banners",
 "simple-home": "A modest old Tehran house: a small courtyard with a pool, a plane tree, plain brick walls",
 "family-wall": "A wall in a simple home with framed family photos and a calendar, a vase of flowers, soft light",
 "child-room": "A small child's room: a crib, a stuffed toy, a pink blanket, a window with morning light",
 "butterfly-garden": "A garden at dawn with white butterflies flying over flowers, soft golden light",
 "strike-plume": "A tall plume of smoke rising over central Tehran in the morning, seen from far away",
 "war-calendar": "A wall calendar with pages flipping from March to July, a window behind showing a city at war",
 "funeral-avenue": "A wide Tehran avenue packed with mourners in black, black banners hanging from buildings",
 "kadhimiya-procession": "The golden domes of the Kadhimiya shrine in Baghdad with a vast crowd of mourners in black",
 "two-coffins": "Two coffins draped in green and black cloth on a stage, one large and one very small, flowers around",
 "road-ahead": "A long straight road through the Iranian desert at dawn toward distant mountains",
 "ancient-tree": "An ancient giant plane tree with huge roots in an Iranian village square, sunlight through the leaves",
 "dawn-horizon": "A wide dawn horizon over Iranian mountains, the sun rising behind clouds",
 "persepolis-dawn": "The ruins of Persepolis at dawn: tall columns and the stairway with carved reliefs, golden light",
 "launch-desert": "A missile launch in the Iranian desert at night: bright flame and smoke trails rising into the dark sky",
 "gulf-skyline-day": "A Gulf city skyline by the sea in daylight: modern towers, a mosque, a calm blue sea",
 "base-radar": "A large radar dish on a military base in the desert, partly destroyed, smoke rising",
 "oil-price-board": "A trading floor screen wall showing oil prices in red rising sharply, charts and numbers",
 "lebanon-hills-dawn": "South Lebanon hills at dawn: olive groves, a village with a mosque minaret, mist in the valleys",
 "assembly-hall": "The hall of the Assembly of Experts in Iran: rows of seats in a semicircle, a podium, a large portrait frame covered in black cloth",
 "pentagon-corridor": "A long corridor inside the Pentagon: polished floor, flags, framed photos on the walls",
 "military-hospital": "A US military hospital ward: rows of beds, medical monitors, a window with daylight",
 "israel-hospital": "An Israeli hospital entrance at night: ambulances, emergency signs, rain on the pavement",
 "fallen-office": "An empty official office with an overturned chair and scattered papers, flags in the corner",
 "senate-count": "The US Senate chamber: semicircle of wooden desks, the presiding officer's dais, a vote board",
 "map-us-senate": "A large wall map of the United States with many states shaded blue and fewer red, on a newsroom wall",
 "jerusalem-vote": "Inside the Knesset plenum: the horseshoe-shaped table, rows of blue seats, the Chagall tapestries on the wall",
 "hague-court": "The International Criminal Court building in The Hague: modern white towers, a green lawn, grey sky",
 "hormuz-patrol": "Iranian fast patrol boats in the Strait of Hormuz with a tanker behind, rocky islands, choppy sea",
 "london-river": "The MI6 building on the Thames in London: the green and cream stepped building, the river, overcast sky",
 "missile-factory": "An underground missile factory: rows of missile bodies on assembly stands, cranes, bright work lights",
 "open-question": "A single empty chair facing a window with Tehran beyond at dusk, a book on a table",
 "classroom-return": "A classroom with a large blackboard full of chalk notes and arrows, wooden desks, afternoon light",
 "final-horizon": "Mountains of Iran at sunset with long golden light, a lone flag pole on a hill",
 "karbala-dusk": "The plain of Karbala at dusk: the golden domes of the shrines in the distance, palm trees, red sky",
 "mediterranean-coast": "The Lebanese Mediterranean coast: rocky shore, waves, a coastal road, mountains rising behind",
 "cedar-valley": "A valley of Lebanon with old cedar trees and snowy mountains",
 "sanaa-old-city": "The old city of Sanaa: tall brown and white tower houses with stained glass windows, a souk lane",
 "iraq-palm-checkpoint": "An Iraqi road checkpoint among palm groves: concrete barriers, a small guard post with flags",
 "gaza-alley-dawn": "A narrow Gaza alley at dawn among damaged buildings, a mural on the wall, hanging wires",
 "khamis-mushait-air": "Khamis Mushait in the Saudi highlands: an air base runway and hangars, mountains, a smoke trail in the sky",
 "yemen-strike-smoke": "A Yemeni mountain town with smoke rising after air strikes, terraced hills, mud-brick houses",
 "hodeidah-port": "The port of Hodeidah on the Red Sea: cranes, damaged warehouses, a few ships at anchor",
 "yemen-school-yard": "A damaged school yard in Yemen: broken desks, a blackboard on a ruined wall, mountains behind",
 "sanaa-evening-street": "An evening street in Sanaa: lamps lighting old tower houses, a small market closing",
}

def after(d):
    have = {b["id"] for b in d["backdrops"]}
    used = []
    for l in d["lines"]:
        for s in l["shots"]:
            src = s.get("src") or ""
            if src.startswith("draw:") and src[5:] not in have and src[5:] not in used: used.append(src[5:])
    for pid in used:
        if pid in MAPS: d["backdrops"].append({"id": pid, "draw": MAPS[pid]})
        else:
            prompt = PLACES.get(pid) or pid.replace("-", " ")
            d["backdrops"].append({"id": pid, "draw": {"kind": "custom", "time": "night" if "night" in pid else "day", "prompt": prompt}})
    # Anchors of rewritten lines move to words they still say.
    moves = {12: {"وبدأتْ": "تقتربُ"}, 89: {"الجزءُ": "لتردّ"}, 104: {"تُعِدُّ": "نهايةٌ"}, 115: {"الجزءِ": "الحسم"},
             128: {"ورقةَ": "سؤالٌ", "هذا": "إيرانَ", "الجزءِ": "الحرب"}, 134: {"كانونَ": "ديسمبر"}}
    def walk(o, m):
        if isinstance(o, dict):
            for k, v in o.items():
                if k == "at" and v in m: o[k] = m[v]
                else: walk(v, m)
        elif isinstance(o, list):
            for v in o: walk(v, m)
    for i, m in moves.items():
        for k in ("shots", "texts", "board"):
            walk(d["lines"][i].get(k), m)
    # The closing bridge asks who stands with Iran; its big word names the next episode, not a "next part".
    for t in d["lines"][128].get("texts", []):
        if t.get("text") == "الجزء التالي": t["text"] = "محور المقاومة"
    print("places restored:", len(used), "without a written description:", [p for p in used if p not in MAPS and p not in PLACES])

review(sys.argv[1], sys.argv[2], FIX, {}, after)
