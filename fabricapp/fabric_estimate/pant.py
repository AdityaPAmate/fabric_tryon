"""Pant fabric cutting-layout calculator (regular-fit formal trouser)."""


def calculate_pant_fabric(
    waist,
    hip,
    pant_len,
    fabric_width=150,
    safety_buffer=0.05
):
    """
    रेग्युलर फिट फॉर्मल पॅन्टसाठी कापडाची सुरक्षित लांबी काढणारे अल्गोरिदम.
    डबल पन्हा (150 cm) डीफॉल्ट आहे, पण सिंगल पन्हा (90 cm) किंवा इतर कोणत्याही
    पन्ह्यासाठी हे अल्गोरिदम आपोआप योग्य रांगा तयार करून अचूक लांबी काढते.

    इनपुट (सर्व मापे cm मध्ये):
        waist         : कमरेचा पूर्ण घेर
        hip           : सीट / हिपचा पूर्ण घेर
        pant_len      : पॅन्टची तयार लांबी (कंबरपट्टीसह)
        fabric_width  : कापडाचा पन्हा (डीफॉल्ट 150 cm - डबल पन्हा)
        safety_buffer : श्रिंकेज व कटिंगसाठी अतिरिक्त मार्जिन (डीफॉल्ट 5%)
    """

    # ०. इनपुट व्हॅलिडेशन (अवैध किंवा निगेटिव्ह मापे रोखण्यासाठी)
    if waist <= 0 or hip <= 0 or pant_len <= 0:
        raise ValueError("waist, hip आणि pant_len ही मापे ० पेक्षा जास्त असावीत!")
    if fabric_width <= 4:
        raise ValueError("fabric_width हे ४ cm (किनार मार्जिन) पेक्षा जास्त असावे!")
    if safety_buffer < 0:
        raise ValueError("safety_buffer निगेटिव्ह असू शकत नाही!")

    # १. कापडाची प्रत्यक्ष वापरता येणारी रुंदी (दोन्ही बाजूंची २-२ सेमी किनार वजा)
    cuttable_width = fabric_width - 4

    # जर पोटाचा/कमरेचा घेर जास्त असेल तर सुरक्षित सीट रेफरन्स घेणे
    max_seat = max(hip, waist + 8)

    # कंबरपट्टीची उंची (~4 cm) वजा करून पायांची प्रत्यक्ष कटिंग लांबी (बॉटम फोल्ड व शिलाईसह)
    front_leg_len = pant_len + 2   # (pant_len - 4) + 6 cm (बॉटम फोल्ड + वरची शिलाई)
    back_leg_len = pant_len + 5    # मागील राईज (Back Rise) साठी अतिरिक्त ३ cm

    # २. पॅन्टचे सर्व भाग आणि त्यांची मापे (नेस्टिंग व शिलाई मार्जिनसह)
    # w = आडवी रुंदी (पन्ह्याकडे), l = उभी लांबी (कापडाच्या लांबीकडे)
    parts = [
        # मुख्य भाग (मागील पाय पुढील पायांपेक्षा थोडे रुंद व उंच असतात)
        {"name": "Back_L",  "w": (max_seat * 0.32) + 2, "l": back_leg_len},
        {"name": "Back_R",  "w": (max_seat * 0.32) + 2, "l": back_leg_len},
        {"name": "Front_L", "w": (max_seat * 0.27) + 2, "l": front_leg_len},
        {"name": "Front_R", "w": (max_seat * 0.27) + 2, "l": front_leg_len},

        # लहान भाग (मुख्य कापडातून कापले जाणारे — अस्तर/पॉकेटिंग वेगळे असते)
        {"name": "Waistband_L",        "w": (waist / 2) + 8, "l": 10},
        {"name": "Waistband_R",        "w": (waist / 2) + 8, "l": 10},
        {"name": "Fly_Top",            "w": 6,               "l": 24},
        {"name": "Fly_Under",          "w": 10,              "l": 24},
        {"name": "Pocket_Facing_1",    "w": 8,               "l": 22},
        {"name": "Pocket_Facing_2",    "w": 8,               "l": 22},
        {"name": "Back_Pocket_Welt_1", "w": 18,              "l": 8},
        {"name": "Back_Pocket_Welt_2", "w": 18,              "l": 8},
        # बेल्ट लूप्स दोन तुकड्यांत (उरलेल्या कोपऱ्यांत सहज बसण्यासाठी)
        {"name": "Belt_Loops_1",       "w": 25,              "l": 4},
        {"name": "Belt_Loops_2",       "w": 25,              "l": 4},
    ]

    # ३. सॉर्टिंग: आधी मोठे भाग (लांबीनुसार उतरत्या क्रमाने) बसवणे
    parts.sort(key=lambda p: (p["l"], p["w"]), reverse=True)

    placed_parts = []   # बसवलेल्या भागांची नोंद
    spare_spaces = []   # कापडावर उरलेल्या रिकाम्या जागांची नोंद
    total_length = 0    # कापडाची एकूण उभी लांबी (cm)

    # ४. प्रत्येक भाग कापडावर बसवण्याचे अल्गोरिदम (Best-Fit पद्धत)
    for part in parts:
        pw, pl = part["w"], part["l"]

        # जर एखाद्या भागाची रुंदी कापडाच्या कटेबल रुंदीपेक्षा जास्त असेल तर एरर द्या
        if pw > cuttable_width:
            raise ValueError(
                f"{part['name']} ची रुंदी ({pw:.1f} cm) कापडाच्या कटेबल रुंदीपेक्षा ({cuttable_width} cm) जास्त आहे!"
            )

        # उरलेल्या जागांमधून 'सर्वात कमी जागा वाया जाणारी' (Best-Fit) जागा शोधणे
        best_idx = -1
        best_leftover_area = float("inf")

        for i, space in enumerate(spare_spaces):
            if pw <= space["w"] and pl <= space["l"]:
                leftover_area = (space["w"] * space["l"]) - (pw * pl)
                if leftover_area < best_leftover_area:
                    best_leftover_area = leftover_area
                    best_idx = i

        # केस अ: उरलेल्या जागेत (Spare Space) भाग बसत असल्यास
        if best_idx != -1:
            space = spare_spaces.pop(best_idx)

            placed_parts.append({
                "name": part["name"],
                "x": round(space["x"], 2),
                "y": round(space["y"], 2),
                "w": round(pw, 2),
                "l": round(pl, 2)
            })

            # भाग बसवल्यानंतर उरलेल्या जागेचे दोन अखंड तुकडे करणे (Larger-Area Split)
            right_w = space["w"] - pw
            bottom_l = space["l"] - pl

            if right_w * space["l"] >= bottom_l * space["w"]:
                # उभे विभाजन (Vertical Split)
                if right_w > 0:
                    spare_spaces.append({"x": space["x"] + pw, "y": space["y"], "w": right_w, "l": space["l"]})
                if bottom_l > 0:
                    spare_spaces.append({"x": space["x"], "y": space["y"] + pl, "w": pw, "l": bottom_l})
            else:
                # आडवे विभाजन (Horizontal Split)
                if right_w > 0:
                    spare_spaces.append({"x": space["x"] + pw, "y": space["y"], "w": right_w, "l": pl})
                if bottom_l > 0:
                    spare_spaces.append({"x": space["x"], "y": space["y"] + pl, "w": space["w"], "l": bottom_l})

        # केस ब: उरलेल्या जागेत बसत नसल्यास खाली नवीन रांग तयार करणे
        else:
            placed_parts.append({
                "name": part["name"],
                "x": 0,
                "y": round(total_length, 2),
                "w": round(pw, 2),
                "l": round(pl, 2)
            })

            # नवीन रांगेत उजवीकडे उरलेली जागा सेव्ह करणे
            remaining_w = cuttable_width - pw
            if remaining_w > 0:
                spare_spaces.append({
                    "x": pw,
                    "y": total_length,
                    "w": remaining_w,
                    "l": pl
                })

            # कापडाच्या एकूण लांबीत या नवीन रांगेची लांबी मिळवणे
            total_length += pl

    # ५. अंतिम कापड: सेफ्टी बफर जोडून मीटरमध्ये रूपांतर
    final_length_cm = total_length * (1 + safety_buffer)
    final_length_m = round(final_length_cm / 100, 2)

    return {
        "fabric_width_cm": fabric_width,
        "raw_length_cm": round(total_length, 2),
        "final_length_meters": final_length_m,
        "placed_parts": placed_parts
    }


def estimate_pant_fabric(data):
    """Adapt validated serializer inputs to the pant layout response payload."""
    fabric_width = 150 if data.get("fabric_width") is None else data["fabric_width"]
    safety_buffer = 0.05 if data.get("safety_buffer") is None else data["safety_buffer"]

    result = calculate_pant_fabric(
        waist=data["waist"],
        hip=data["hip"],
        pant_len=data["pant_len"],
        fabric_width=fabric_width,
        safety_buffer=safety_buffer,
    )
    return {
        "status": "estimated",
        "garment_type": "pant",
        "estimate_type": "pant_cutting_layout",
        "safety_buffer": safety_buffer,
        **result,
    }
