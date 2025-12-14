// ===================================================================
// 栄養価計算ツール (FoodData Central API 利用)
// ===================================================================

// USDA FoodData Central API キー
const FDC_API_KEY = "9FLW8He8iOFabScp2glL30lIAb6DUrgxxpy90mox";
// ===================================================================

// ★★★ 日本語 - 英語 翻訳辞書 ★★★
const TRANSLATION_MAP = {
    "納豆": "natto",
    "鶏むね肉": "chicken breast",
    "鶏もも肉": "chicken thigh",
    "りんご": "apple",
    "バナナ": "banana",
    "牛乳": "milk",
    "豆腐": "tofu",
    "卵": "egg",
    "白米": "white rice",
    "玄米": "brown rice",
    "キャベツ": "cabbage",
    "じゃがいも": "potato",
    "にんじん": "carrot",
    "トマト": "tomato",
    "鮭": "salmon",
    "豚肉": "pork",
    "牛肉": "beef",
    "パン": "bread",
    "きゅうり": "cucumber",
    "ピーマン": "green pepper",
    "ブロッコリー": "broccoli",
    "サバ": "mackerel",
    // 必要に応じて、この辞書に追加してください
};

const itemListDiv = document.getElementById('item-list');
const totalCalorieEl = document.getElementById('total-calorie');
const totalProteinEl = document.getElementById('total-protein');
const totalFatEl = document.getElementById('total-fat');
const totalCarbEl = document.getElementById('total-carb');

let itemsData = []; // 食材データを保持する配列

// ===================================================================
// UI関連の関数
// ===================================================================

// 初期表示時やアイテム追加時にUIを更新
function renderItems() {
    itemListDiv.innerHTML = ''; // リストをクリア
    itemsData.forEach((item, index) => {
        // 重量フィールドのvalueを調整。nullまたは0なら空欄にする。
        const weightValue = (item.weight === null || item.weight === 0) ? '' : item.weight;

        const itemDiv = document.createElement('div');
        itemDiv.className = 'item-row';
        itemDiv.innerHTML = `
            <input type="text" class="food-name" placeholder="食材名 (例: 納豆, apple)" value="${item.name || ''}" data-index="${index}">
            <input type="number" class="food-weight" placeholder="重量 (g)" value="${weightValue}" data-index="${index}" min="1">
            <button class="fetch-btn" data-index="${index}">データ取得</button>
            <span class="nutrition-info" id="nutrition-info-${index}">
                ${item.calorie ? `カロリー: ${item.calorie.toFixed(1)} kcal | P: ${item.protein.toFixed(1)} g | F: ${item.fat.toFixed(1)} g | C: ${item.carb.toFixed(1)} g` : '未取得'}
            </span>
            <button class="delete-btn" data-index="${index}">削除</button>
        `;
        itemListDiv.appendChild(itemDiv);
    });

    // イベントリスナーを再設定
    document.querySelectorAll('.fetch-btn').forEach(button => {
        button.addEventListener('click', (e) => {
            const index = parseInt(e.target.dataset.index);
            fetchNutritionData(index);
        });
    });

    document.querySelectorAll('.delete-btn').forEach(button => {
        button.addEventListener('click', (e) => {
            const index = parseInt(e.target.dataset.index);
            deleteItem(index);
        });
    });

    document.querySelectorAll('.food-name, .food-weight').forEach(input => {
        input.addEventListener('change', updateItemNameAndWeight);
    });

    calculateTotals(); // 合計を再計算
}

// アイテム名と重量の変更をデータに反映
function updateItemNameAndWeight(e) {
    const index = parseInt(e.target.dataset.index);
    const value = e.target.value;
    if (e.target.classList.contains('food-name')) {
        itemsData[index].name = value;
    } else if (e.target.classList.contains('food-weight')) {
        // 入力が空欄の場合はnullとして保持
        itemsData[index].weight = value === '' ? null : parseFloat(value) || 0;
        // 重量変更時も合計を再計算
        calculateTotals();
    }
}

// アイテムを削除
function deleteItem(index) {
    itemsData.splice(index, 1);
    renderItems();
}

// アイテムを追加
document.getElementById('add-item-btn').addEventListener('click', () => {
    itemsData.push({
        name: '',
        // 修正点: weightの初期値をnullに変更
        weight: null, 
        calorie: 0,
        protein: 0,
        fat: 0,
        carb: 0,
        fdcId: null 
    });
    renderItems();
});

// ===================================================================
// API連携とデータ処理
// ===================================================================

/**
 * 食材名を翻訳する (辞書を使用)
 * @param {string} foodName 
 * @returns {string} 英語名、または翻訳できなかった場合は元の文字列を返す
 */
function translateFoodName(foodName) {
    const normalizedName = foodName.trim().toLowerCase();
    
    if (TRANSLATION_MAP[normalizedName]) {
        return TRANSLATION_MAP[normalizedName];
    }
    
    return foodName;
}

/**
 * 栄養素のIDを検索
 * @param {string} foodName 
 * @returns {Promise<number|null>} FDC IDを返す
 */
async function searchFdcId(foodName) {
    const searchName = translateFoodName(foodName); 
    
    if (!searchName.trim()) return null;

    const searchUrl = `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${FDC_API_KEY}&query=${encodeURIComponent(searchName)}&dataType=Survey (FNDDS)&pageSize=1`;

    try {
        const response = await fetch(searchUrl);
        const data = await response.json();

        if (data.foods && data.foods.length > 0) {
            return data.foods[0].fdcId; 
        } else {
            console.error(`"${searchName}" (検索語) の検索結果が見つかりませんでした。`);
            return null;
        }
    } catch (error) {
        console.error("FDC IDの検索中にエラーが発生しました:", error);
        return null;
    }
}

/**
 * FDC IDから栄養データを取得
 * @param {number} fdcId 
 * @returns {Promise<object|null>} 栄養素オブジェクト (100gあたり) を返す
 */
async function getNutritionData(fdcId) {
    const detailUrl = `https://api.nal.usda.gov/fdc/v1/food/${fdcId}?api_key=${FDC_API_KEY}`;

    try {
        const response = await fetch(detailUrl);
        const data = await response.json();
        
        const nutrition = { calorie: 0, protein: 0, fat: 0, carb: 0 };
        
        if (data.foodNutrients) {
            data.foodNutrients.forEach(nutrient => {
                const amount = nutrient.amount || 0; 
                const nutrientId = nutrient.nutrient.id; 

                if (nutrientId === 1008) { 
                    nutrition.calorie = amount;
                } else if (nutrientId === 1003) { 
                    nutrition.protein = amount;
                } else if (nutrientId === 1004) { 
                    nutrition.fat = amount;
                } else if (nutrientId === 1005) { 
                    nutrition.carb = amount;
                }
            });
            return nutrition;
        } else {
            console.error(`FDC ID ${fdcId} の栄養データが見つかりませんでした。`);
            return null;
        }
    } catch (error) {
        console.error("栄養データの取得中にエラーが発生しました:", error);
        return null;
    }
}

/**
 * メインのデータ取得処理
 * @param {number} index 
 */
async function fetchNutritionData(index) {
    const item = itemsData[index];
    const infoSpan = document.getElementById(`nutrition-info-${index}`);
    infoSpan.textContent = '取得中...';
    
    // 重量が入っていない場合はエラー表示
    if (!item.name || !item.weight || item.weight <= 0) {
        infoSpan.textContent = '失敗 (食材名と重量を入力してください)';
        item.calorie = item.protein = item.fat = item.carb = 0;
        calculateTotals();
        return;
    }

    // 1. FDC IDの検索
    const fdcId = await searchFdcId(item.name);

    if (!fdcId) {
        infoSpan.textContent = '失敗 (食材が見つかりません/辞書にありません)';
        item.calorie = item.protein = item.fat = item.carb = 0;
        calculateTotals();
        return;
    }
    
    // 2. 栄養データの取得 (100gあたり)
    const per100gNutrition = await getNutritionData(fdcId);

    if (per100gNutrition) {
        // データを保存（アイテムの重量に合わせて計算）
        const ratio = item.weight / 100;
        
        item.calorie = per100gNutrition.calorie * ratio;
        item.protein = per100gNutrition.protein * ratio;
        item.fat = per100gNutrition.fat * ratio;
        item.carb = per100gNutrition.carb * ratio;
        
        infoSpan.textContent = `カロリー: ${item.calorie.toFixed(1)} kcal | P: ${item.protein.toFixed(1)} g | F: ${item.fat.toFixed(1)} g | C: ${item.carb.toFixed(1)} g`;
    } else {
        infoSpan.textContent = '失敗 (データ取得エラー)';
        item.calorie = item.protein = item.fat = item.carb = 0;
    }
    
    calculateTotals();
}

// 全体の合計を計算して表示
function calculateTotals() {
    const totals = itemsData.reduce((acc, item) => {
        // APIからデータが取得できており、かつ重量が入力されている場合のみ加算
        if (item.calorie > 0 && item.weight !== null && item.weight > 0) {
            // 重量に合わせて再計算する必要はない (fetchNutritionDataで既に計算済みのため)
            acc.calorie += item.calorie;
            acc.protein += item.protein;
            acc.fat += item.fat;
            acc.carb += item.carb;
        }
        return acc;
    }, { calorie: 0, protein: 0, fat: 0, carb: 0 });

    totalCalorieEl.value = totals.calorie.toFixed(1);
    totalProteinEl.value = totals.protein.toFixed(1);
    totalFatEl.value = totals.fat.toFixed(1);
    totalCarbEl.value = totals.carb.toFixed(1);
}

// 初期化
document.addEventListener('DOMContentLoaded', () => {
    // 初期化
    itemsData = []; 
    renderItems();
});