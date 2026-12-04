"""Shirt fabric cutting-layout calculator (regular-fit full-sleeve shirt)."""


def calculate_shirt_fabric(
    chest,
    stomach,
    shirt_len,
    sleeve_len,
    shoulder,
    fabric_width=150,
    safety_buffer=0.05
):
    """
    रेग्युलर फिट फुल-स्लीव्ह शर्टसाठी कापडाची सुरक्षित लांबी काढणारे अल्गोरिदम.
    हे अल्गोरिदम सर्व प्रकारच्या कापडासाठी (प्लेन, प्रिंटेड, पट्टे, चौकडी) थेट काम करते.

    इनपुट (सर्व मापे cm मध्ये):
        chest         : छातीचा पूर्ण घेर
        stomach       : पोटाचा पूर्ण घेर
        shirt_len     : शर्टची तयार लांबी
        sleeve_len    : बाहीची तयार लांबी
        shoulder      : खांद्याची रुंदी
        fabric_width  : कापडाचा पन्हा (डीफॉल्ट 150 cm)
        safety_buffer : श्रिंकेज व कटिंगसाठी अतिरिक्त मार्जिन (डीफॉल्ट 5%)
    """

    # १. कापडाची प्रत्यक्ष वापरता येणारी रुंदी (दोन्ही बाजूंची २-२ सेमी किनार वजा)
    cuttable_width = fabric_width - 4
    max_girth = max(chest, stomach)  # छाती किंवा पोट यापैकी मोठे माप
    ease = 12                        # रेग्युलर फिटसाठी सैलपणा (Loosening)

    # २. शर्टचे सर्व भाग आणि त्यांची मापे (शिलाई मार्जिनसह)
    # w = आडवी रुंदी (पन्ह्याकडे), l = उभी लांबी (कापडाच्या लांबीकडे)
    parts = [
        # मुख्य भाग
        {"name": "Back",     "w": (max_girth + ease) / 2 + 2, "l": shirt_len + 6},
        {"name": "Front_L",  "w": (max_girth + ease) / 4 + 5, "l": shirt_len + 6},
        {"name": "Front_R",  "w": (max_girth + ease) / 4 + 5, "l": shirt_len + 6},
        {"name": "Sleeve_1", "w": (chest * 0.44) + 4,         "l": sleeve_len + 3},
        {"name": "Sleeve_2", "w": (chest * 0.44) + 4,         "l": sleeve_len + 3},

        # लहान भाग (सुरक्षित स्टँडर्ड मापांसह)
        {"name": "Yoke_1",    "w": shoulder + 4,         "l": 16},
        {"name": "Yoke_2",    "w": shoulder + 4,         "l": 16},
        {"name": "Collar_1",  "w": (chest * 0.42) + 4,   "l": 10},
        {"name": "Collar_2",  "w": (chest * 0.42) + 4,   "l": 10},
        {"name": "Band_1",    "w": (chest * 0.42) + 6,   "l": 6},
        {"name": "Band_2",    "w": (chest * 0.42) + 6,   "l": 6},
        {"name": "Pocket",    "w": 18,                   "l": 20},
        {"name": "Placket_1", "w": 6,                    "l": 18},
        {"name": "Placket_2", "w": 6,                    "l": 18},
    ]

    # ४ कफ (प्रत्येक बाहीसाठी २ तुकडे)
    for i in range(1, 5):
        parts.append({"name": f"Cuff_{i}", "w": 28, "l": 9})

    # ३. सॉर्टिंग: आधी मोठे भाग (लांबीनुसार उतरत्या क्रमाने) बसवणे
    parts.sort(key=lambda p: (p["l"], p["w"]), reverse=True)

    placed_parts = []   # बसवलेल्या भागांची नोंद
    spare_spaces = []   # कापडावर उरलेल्या रिकाम्या जागांची नोंद
    total_length = 0    # कापडाची एकूण उभी लांबी (cm)

    # ४. प्रत्येक भाग कापडावर बसवण्याचे अल्गोरिदम (Best-Fit पद्धत)
    for part in parts:
        pw, pl = part["w"], part["l"]

        # जर एखाद्या भागाची रुंदी कापडाच्या पन्ह्यापेक्षा जास्त असेल तर एरर द्या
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

    # ५. अंतिम कापड: ५% सेफ्टी बफर जोडून मीटरमध्ये रूपांतर
    final_length_cm = total_length * (1 + safety_buffer)
    final_length_m = round(final_length_cm / 100, 2)

    return {
        "fabric_width_cm": fabric_width,
        "raw_length_cm": round(total_length, 2),
        "final_length_meters": final_length_m,
        "placed_parts": placed_parts
    }


def estimate_shirt_fabric(data):
    """Adapt validated serializer inputs to the shirt layout response payload."""
    result = calculate_shirt_fabric(
        chest=data["chest"],
        stomach=data["stomach"],
        shirt_len=data["shirt_len"],
        sleeve_len=data["sleeve_len"],
        shoulder=data["shoulder"],
        fabric_width=data["fabric_width"],
        safety_buffer=data["safety_buffer"],
    )
    return {
        "status": "estimated",
        "garment_type": "shirt",
        "estimate_type": "shirt_cutting_layout",
        "safety_buffer": data["safety_buffer"],
        **result,
    }
