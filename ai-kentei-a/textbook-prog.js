window.TEXTBOOK_PROG=[
{id:"prog-python",cat:"プログラミング",unit:"Python基礎",title:"Python基礎 ― ロッカーとたい焼きの型",emoji:"🐍",pages:[
{h:"リストは番号付きロッカー、スライスは食パン",body:`<div class="analogy">駅のロッカーを思い浮かべてください。0番、1番、2番…と番号が付いていて、中身を順番に取り出せます。Pythonの<b>リスト</b>はこのロッカーです。番号（インデックス）は<b>0から</b>始まります。</div>
<p>では、食パン6枚から「1枚目から5枚目の手前まで、2枚おきに取る」としたら？ これが<b>スライス</b>です。</p>
<pre><code>x = [0, 1, 2, 3, 4, 5]
print(x[1:5:2])   # [1, 3]
print(x[-2:])     # [4, 5] 後ろから2個
print(x[::-1])    # [5, 4, 3, 2, 1, 0] 逆向き</code></pre>
<div class="term"><b>スライス x[start:stop:step]</b><br>startは含む、stopは<b>含まない</b>、stepは間隔。上の例は番号1と3だけが選ばれます。stopを「5まで」と読むと間違えます。</div>
<div class="fig"><svg viewBox="0 0 320 90" width="100%"><rect x="10" y="25" width="45" height="40" rx="6" fill="#a8a8d0"/><rect x="60" y="25" width="45" height="40" rx="6" fill="#ffd23f"/><rect x="110" y="25" width="45" height="40" rx="6" fill="#a8a8d0"/><rect x="160" y="25" width="45" height="40" rx="6" fill="#ffd23f"/><rect x="210" y="25" width="45" height="40" rx="6" fill="#a8a8d0"/><rect x="260" y="25" width="45" height="40" rx="6" fill="#ff5470"/><text x="32" y="50" text-anchor="middle" fill="#222">0</text><text x="82" y="50" text-anchor="middle" fill="#222">1</text><text x="132" y="50" text-anchor="middle" fill="#222">2</text><text x="182" y="50" text-anchor="middle" fill="#222">3</text><text x="232" y="50" text-anchor="middle" fill="#222">4</text><text x="282" y="50" text-anchor="middle" fill="#222">5</text><text x="160" y="15" text-anchor="middle" fill="#f2f2ff" font-size="12">黄色が x[1:5:2]、赤の5は含まない</text></svg></div>
<p>まず番号を指で数えてから値を当てる。これが一番の近道です。</p>`},
{h:"辞書は名前で引く電話帳",body:`<div class="analogy">ロッカーは番号で探しました。今度は電話帳です。「田中さん」で引けば番号が出る。番号ではなく<b>名前（キー）</b>で引くのが<b>辞書（dict）</b>です。</div>
<pre><code>d = {'a': 1, 'b': 2}
print(d['a'])          # 1
print(d.get('c', 10))  # 10（なければ10）
print(d.get('c'))      # None</code></pre>
<p>電話帳に載っていない名前を無理に引くと、Pythonは怒ります。<code>d['c']</code> は <b>KeyError</b> です。</p>
<p>でも受付の人に「なければ10番を教えて」と頼んでおけば穏やかです。それが <code>get(キー, 代わりの値)</code> です。</p>
<div class="term"><b>使い分け</b><br>必ずあるはず → <code>d['a']</code><br>ないかもしれない → <code>d.get('c', 10)</code></div>
<p>試験では「getの第2引数」が答えになる問題がよく出ます。慌てず、キーがあるか先に確認しましょう。</p>`},
{h:"荷物の足し方と、ファスナー",body:`<div class="analogy">引っ越しの段ボールに荷物を足します。箱を<b>そのまま1個</b>入れるか、中身を<b>ばらして</b>入れるかで結果が変わります。</div>
<pre><code>a = [1, 2]
a.extend([3, 4])  # 中身をばらして追加
a.append(5)       # 5を1個追加
print(a)          # [1, 2, 3, 4, 5]</code></pre>
<p>もし <code>append([3, 4])</code> なら、箱ごと入って <code>[1, 2, [3, 4]]</code> という入れ子になります。</p>
<div class="analogy">次は上着のファスナー。左右の歯が1つずつ噛み合います。<b>zip</b>は2つのリストを同じ位置同士で組にします。</div>
<pre><code>print(list(zip([1, 2], ['a', 'b', 'c'])))
# [(1, 'a'), (2, 'b')]</code></pre>
<p>片方が短いと、そこで止まります。余った 'c' は切り捨て。補ってはくれません。</p>
<div class="term"><b>覚え方</b> append＝そのまま1個／extend＝ばらして追加／zip＝短い方に合わせる</div>`},
{h:"リスト内包表記は仕分けベルト",body:`<div class="analogy">工場のベルトコンベアを想像してください。材料が流れてきて、検品で選ばれたものだけが加工されて箱に入ります。</div>
<pre><code>print([i * i for i in range(5) if i % 2 == 0])
# [0, 4, 16]</code></pre>
<p>流れは3段階です。</p>
<ul><li><b>for</b>：0,1,2,3,4 が流れてくる</li><li><b>if</b>：偶数 0,2,4 だけ通す（%は割り算の余り）</li><li><b>左端の式</b>：i*i に加工して箱へ</li></ul>
<p>普通のfor文で4行書く仕事を、1行に畳んだ書き方が<b>リスト内包表記</b>です。新しい技法ではなく、短縮形だと思うと怖くありません。</p>
<div class="fig"><svg viewBox="0 0 320 80" width="100%"><rect x="5" y="25" width="85" height="35" rx="8" fill="#4dc3ff"/><rect x="118" y="25" width="85" height="35" rx="8" fill="#ffd23f"/><rect x="230" y="25" width="85" height="35" rx="8" fill="#2ee66b"/><text x="47" y="47" text-anchor="middle" fill="#222" font-size="12">for 回す</text><text x="160" y="47" text-anchor="middle" fill="#222" font-size="12">if 絞る</text><text x="272" y="47" text-anchor="middle" fill="#222" font-size="12">式で変換</text><text x="105" y="47" fill="#f2f2ff">→</text><text x="218" y="47" fill="#f2f2ff">→</text></svg></div>
<p>読む順番は「回す→絞る→変換」。左から読まないのがコツです。</p>`},
{h:"関数は自動販売機、引数は投入口",body:`<div class="analogy">自動販売機にコインを入れると飲み物が出ます。入れるものが<b>引数</b>、出てくるものが<b>戻り値（return）</b>です。</div>
<pre><code>def f(a, b=2, *args):
    return a + b + sum(args)

print(f(1, 3, 4, 5))  # 13
print(f(1))           # 3</code></pre>
<p>1つ目の呼び出しでは、左から順に a=1、b=3 と入ります。余った 4 と 5 は、大きな袋 <b>*args</b> にタプル (4, 5) としてまとまります。だから 1+3+9=13 です。</p>
<p>2つ目では b が渡されなかったので、<b>デフォルト値</b>の2が使われます。「いつものやつで」という注文です。</p>
<div class="term"><b>引数の割り当て</b><br>左から順に入る。デフォルト値は渡されなかったときだけ。余りは *args の袋へ。</div>
<p>試験では、まず「誰に何が入ったか」をメモしてから計算しましょう。</p>`},
{h:"クラスはたい焼きの型",body:`<div class="analogy">たい焼きの型があれば、同じ形のたい焼きを何個でも焼けます。型が<b>クラス</b>、焼けた1個1個が<b>インスタンス</b>です。あんこや焼き加減は1個ごとに違います。</div>
<pre><code>class Counter:
    def __init__(self):
        self.count = 0
    def inc(self):
        self.count += 1

c = Counter()
c.inc(); c.inc()
print(c.count)  # 2</code></pre>
<p><b>__init__</b> は焼きたての初期設定。<b>self</b> は「このたい焼き自身」という意味で、self.count はその個体が覚えている数です。だから inc を呼ぶたびに増え続けます。</p>
<p>型を親から受け継ぐのが<b>継承</b>です。犬は動物の一種、という関係です。</p>
<pre><code>class Animal:
    def __init__(self, name):
        self.name = name
class Dog(Animal):
    def __init__(self, name, age):
        super().__init__(name)  # 親の初期設定
        self.age = age

d = Dog('Pochi', 3)
print(d.name, d.age)  # Pochi 3</code></pre>
<p><b>super().__init__(name)</b> を忘れると、名前が設定されずエラーになります。子で上書きしたら、親も呼ぶ。これが定型です。</p>`},
{h:"まとめ",body:`<div class="summary"><p><b>この章のまとめ</b></p>
<ul><li>リスト＝番号付きロッカー。スライスは開始を含む・終了を含まない</li><li>辞書＝名前で引く電話帳。ないかもしれないキーは get</li><li>appendは1個、extendはばらして、zipは短い方まで</li><li>内包表記は「回す→絞る→変換」</li><li>クラス＝型、self＝自分自身、継承では super() を呼ぶ</li></ul></div>
<p><b>演習で確かめる前に覚える3点</b></p>
<ul><li>スライスは番号を列挙してから値を当てる（stopは含まない）</li><li>引数は左から割り当て、余りは *args、デフォルトは未指定時だけ</li><li>子クラスの __init__ では super().__init__(...) を忘れない</li></ul>
<p>ここまで来れば、Pythonの読み書きの土台はできています。次は数字を大量に扱う道具へ進みましょう。</p>`}
]},
{id:"prog-numpy",cat:"プログラミング",unit:"NumPy/Pandas",title:"NumPy/Pandas ― 卵パックと名簿",emoji:"🥚",pages:[
{h:"ndarrayは卵パック、shapeは縦×横",body:`<div class="analogy">卵を1個ずつ手で運ぶと大変です。パックに入れれば、まとめて一気に運べます。<b>NumPy</b>は数字専用の卵パックで、表計算を高速にしたような道具です。</div>
<p>パックそのものが <b>ndarray</b>（配列）。何行何列かを示すのが <b>shape</b> です。</p>
<pre><code>import numpy as np
arr = np.arange(6).reshape(2, 3)
print(arr)
# [[0 1 2]
#  [3 4 5]]
print(arr.shape, arr.T.shape)  # (2, 3) (3, 2)</code></pre>
<p><b>reshape(2, 3)</b> は「2行3列のパックに詰め替えて」という指示。要素数は6個のまま変わりません。<b>.T</b> はパックを横倒しにする転置で、行と列が入れ替わります。</p>
<div class="fig"><svg viewBox="0 0 320 110" width="100%"><rect x="30" y="20" width="120" height="70" rx="8" fill="#4dc3ff"/><text x="90" y="50" text-anchor="middle" fill="#222">2行 × 3列</text><text x="90" y="72" text-anchor="middle" fill="#222" font-size="12">shape (2, 3)</text><text x="165" y="60" fill="#f2f2ff">.T →</text><rect x="200" y="10" width="80" height="90" rx="8" fill="#ffd23f"/><text x="240" y="50" text-anchor="middle" fill="#222">3行 × 2列</text><text x="240" y="72" text-anchor="middle" fill="#222" font-size="12">shape (3, 2)</text></svg></div>
<div class="term"><b>shapeは (行数, 列数)</b> の順。reshapeの引数も同じ順で読みます。</div>`},
{h:"ブロードキャストは型紙を引き伸ばす",body:`<div class="analogy">小さい型紙を、大きな布に合わせて引き伸ばして重ねる場面を想像してください。形が違っても、伸ばせれば重ねられます。</div>
<pre><code>import numpy as np
a = np.array([[1], [2]])       # 形 (2, 1) 縦
b = np.array([10, 20, 30])     # 形 (3,) 横
print(a + b)
# [[11 21 31]
#  [12 22 32]]</code></pre>
<p>a は縦2段、b は横3つ。両方を引き伸ばして 2行3列にすると、1行目は 1+[10,20,30]、2行目は 2+[10,20,30] になります。これが<b>ブロードキャスト</b>です。</p>
<div class="fig"><svg viewBox="0 0 320 110" width="100%"><rect x="20" y="15" width="45" height="35" fill="#ff5470"/><rect x="20" y="55" width="45" height="35" fill="#ff5470"/><text x="42" y="38" text-anchor="middle" fill="#222">1</text><text x="42" y="78" text-anchor="middle" fill="#222">2</text><text x="80" y="60" fill="#f2f2ff">+</text><rect x="105" y="35" width="45" height="35" fill="#4dc3ff"/><rect x="155" y="35" width="45" height="35" fill="#4dc3ff"/><rect x="205" y="35" width="45" height="35" fill="#4dc3ff"/><text x="127" y="58" text-anchor="middle" fill="#222" font-size="12">10</text><text x="177" y="58" text-anchor="middle" fill="#222" font-size="12">20</text><text x="227" y="58" text-anchor="middle" fill="#222" font-size="12">30</text><text x="160" y="100" text-anchor="middle" fill="#f2f2ff" font-size="12">両方伸びて 2行3列になる</text></svg></div>
<div class="term"><b>ルール</b> 末尾の次元から比べ、大きさ1の次元は相手に合わせて引き伸ばされます。合わないとエラーです。</div>
<p>縦横を取り違えると答えが変わります。まず形を書く習慣をつけましょう。</p>`},
{h:"mean(axis)は、どっち向きにつぶすか",body:`<div class="analogy">クラス全員の身長と体重の表があります。「身長の平均、体重の平均」と科目ごとに集計するか、「生徒ごとの平均」を出すか。つぶす向きで答えが変わります。</div>
<pre><code>import numpy as np
arr = np.array([[1, 2], [3, 4]])
print(arr.mean(axis=0))  # [2. 3.] 列ごと
print(arr.mean(axis=1))  # [1.5 3.5] 行ごと
print(arr.mean())        # 2.5 全体</code></pre>
<p><b>axis=0</b> は縦方向につぶすので、列の統計が残ります。1列目は (1+3)/2=2、2列目は (2+4)/2=3 です。</p>
<p><b>axis=1</b> は横方向につぶすので、行の統計が残ります。</p>
<table><tr><th>指定</th><th>つぶれる向き</th><th>残るもの</th></tr><tr><td>axis=0</td><td>縦（行方向）</td><td>列ごとの値</td></tr><tr><td>axis=1</td><td>横（列方向）</td><td>行ごとの値</td></tr></table>
<div class="term"><b>覚え方</b>「axis=0は列の統計、axis=1は行の統計」。残る方で覚えると迷いません。</div>`},
{h:"DataFrameは名簿、ilocは座席番号",body:`<div class="analogy">学校の名簿には、名前・組・点数の列があります。列に名前が付いた表が <b>DataFrame</b>（Pandas）です。NumPyの卵パックに名札を付けた感じです。</div>
<pre><code>import pandas as pd
df = pd.DataFrame({'g': ['A', 'A', 'B'],
                   'v': [1, 3, 10]})
print(df.iloc[0, 1])  # 1（0行目・1列目）</code></pre>
<p>探し方は2通りあります。<b>iloc</b> は「前から0番目の席」という<b>位置</b>で探す方法。<b>loc</b> は「田中さん」という<b>ラベル（名前）</b>で探す方法です。</p>
<div class="term"><b>iloc の i は integer（位置）</b>、loc は label（ラベル）。頭文字で区別しましょう。旧APIの ix は廃止済みです。</div>
<p>ついでに、条件で抜き出す方法も覚えましょう。型紙で型抜きするイメージです。</p>
<pre><code>import numpy as np
a = np.array([1, 5, 2, 8])
print(a[a &gt; 4])  # [5 8]</code></pre>
<p>a &gt; 4 は [False, True, False, True] という<b>真偽値マスク</b>を作り、Trueの位置だけが残ります。</p>`},
{h:"groupbyはクラスごとに集計、fillnaは穴埋め",body:`<div class="analogy">全校生徒の点数を、クラスごとに分けて合計したい。まず組ごとに分けて、それから集計します。</div>
<pre><code>import pandas as pd
df = pd.DataFrame({'g': ['A', 'A', 'B'],
                   'v': [1, 3, 10]})
print(df.groupby('g')['v'].sum().tolist())
# [4, 10]</code></pre>
<p>A組は 1+3=4、B組は10。<b>groupby</b> は「分ける→集計する」の2段階で、SQLのGROUP BYと同じ発想です。meanやcountにも変えられます。</p>
<div class="analogy">名簿に空欄があったら？ 空欄（欠損値NaN）を0で埋めるのが穴埋めです。</div>
<pre><code>s = pd.Series([1.0, None, 3.0])
print(s.fillna(0).tolist())  # [1.0, 0.0, 3.0]</code></pre>
<div class="term"><b>動詞で区別</b> fillna＝埋める／dropna＝落とす（行を除く）／isna＝調べる（真偽値を返す）</div>`},
{h:"行列積@は、内側が消えて外側が残る",body:`<div class="analogy">乗り換え案内を想像してください。駅Aから中継駅を経て駅Bへ。中継の部分は表に出ず、出発と到着だけが残ります。</div>
<p>行列積 <b>A @ B</b> も同じです。Aが (2, 3)、Bが (3, 4) なら、真ん中の3同士が合って消え、結果は <b>(2, 4)</b> になります。</p>
<div class="fig"><svg viewBox="0 0 320 90" width="100%"><rect x="15" y="25" width="80" height="40" rx="8" fill="#4dc3ff"/><rect x="125" y="25" width="80" height="40" rx="8" fill="#ffd23f"/><rect x="235" y="25" width="70" height="40" rx="8" fill="#2ee66b"/><text x="55" y="50" text-anchor="middle" fill="#222">(2, 3)</text><text x="165" y="50" text-anchor="middle" fill="#222">(3, 4)</text><text x="270" y="50" text-anchor="middle" fill="#222">(2, 4)</text><text x="110" y="50" fill="#f2f2ff">@</text><text x="218" y="50" fill="#f2f2ff">→</text><text x="160" y="15" text-anchor="middle" fill="#f2f2ff" font-size="12">内側の3が消え、外側が残る</text></svg></div>
<p>条件は「Aの列数＝Bの行数」。合わなければ計算できません。機械学習では、データと重みの掛け算で毎日使われます。</p>
<p>なお <code>*</code> は要素ごとの掛け算で、<code>@</code> とは別物です。ここを取り違えないようにしましょう。</p>
<div class="term"><b>覚え方</b> (2,3) @ (3,4) → (2,4)。内側が消えて外側が残る。</div>`},
{h:"まとめ",body:`<div class="summary"><p><b>この章のまとめ</b></p>
<ul><li>ndarray＝数字のパック、shape＝(行, 列)、reshapeで詰め替え</li><li>ブロードキャスト＝小さい方を引き伸ばして重ねる</li><li>axis=0は列の統計、axis=1は行の統計</li><li>DataFrame＝名札付きの表、ilocは位置、locはラベル</li><li>groupbyは分けて集計、fillnaは欠損を埋める</li></ul></div>
<p><b>演習で確かめる前に覚える3点</b></p>
<ul><li>形（shape）を先に書き、ブロードキャストと@の結果を予測する</li><li>真偽値マスクは「条件で作って、Trueだけ抜く」</li><li>@は内側が消えて外側が残る。*とは別物</li></ul>
<p>表を扱えるようになりました。次は「速く探す・速く並べる」工夫の話です。</p>`}
]},
{id:"prog-algo",cat:"プログラミング",unit:"アルゴリズム・データ構造",title:"アルゴリズム ― 探し方と並べ方",emoji:"🔍",pages:[
{h:"計算量は「人数が増えたら、どれだけ大変か」",body:`<div class="analogy">100人の名簿から名前を探すのと、100万人の名簿から探すのでは大変さが違います。人数nが増えたとき、手間がどう増えるかを示すのが<b>計算量</b>です。</div>
<p>書き方は <b>O記法</b>（オーダー記法）。ざっくりした増え方だけを見ます。</p>
<table><tr><th>記法</th><th>イメージ</th><th>例</th></tr><tr><td>O(1)</td><td>人数によらず一瞬</td><td>ロッカー番号で直接取る</td></tr><tr><td>O(log n)</td><td>半分ずつ減る</td><td>二分探索</td></tr><tr><td>O(n)</td><td>人数分だけ手間</td><td>先頭から順に探す</td></tr><tr><td>O(n log n)</td><td>少し重いが実用的</td><td>速いソート</td></tr><tr><td>O(n²)</td><td>人数の2乗で爆発</td><td>単純なソート</td></tr></table>
<div class="fig"><svg viewBox="0 0 320 130" width="100%"><line x1="35" y1="110" x2="300" y2="110" stroke="#a8a8d0"/><line x1="35" y1="110" x2="35" y2="10" stroke="#a8a8d0"/><path d="M35 105 L300 100" stroke="#2ee66b" fill="none" stroke-width="3"/><path d="M35 105 Q120 55 300 45" stroke="#4dc3ff" fill="none" stroke-width="3"/><path d="M35 110 L300 35" stroke="#ffd23f" fill="none" stroke-width="3"/><path d="M35 110 Q180 105 260 15" stroke="#ff5470" fill="none" stroke-width="3"/><text x="270" y="95" fill="#2ee66b" font-size="11">O(1)</text><text x="270" y="42" fill="#4dc3ff" font-size="11">O(log n)</text><text x="270" y="30" fill="#ffd23f" font-size="11">O(n)</text><text x="240" y="18" fill="#ff5470" font-size="11">O(n²)</text><text x="170" y="125" text-anchor="middle" fill="#f2f2ff" font-size="11">n（データ数）→</text></svg></div>
<p>正確な秒数ではなく「増え方の形」を見る。ここがポイントです。</p>`},
{h:"二分探索は辞書を半分ずつ開く",body:`<div class="analogy">辞書で「ねこ」を探すとき、1ページ目からめくりません。真ん中を開いて、前か後かを判断して、また半分に絞ります。</div>
<p>これが<b>二分探索</b>です。前提は、データが<b>ソート済み</b>であること。辞書があいうえお順だからできる技です。</p>
<pre><code>def binary_search(a, target):
    lo, hi = 0, len(a) - 1
    while lo &lt;= hi:
        mid = (lo + hi) // 2
        if a[mid] == target:
            return mid
        elif a[mid] &lt; target:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1</code></pre>
<p>1回比べるごとに候補が半分になります。100万件でも約20回で見つかります。</p>
<div class="term"><b>計算量 O(log n)</b>「半分ずつ減る＝log」と結び付け、ソート済みが前提だとセットで覚えましょう。</div>`},
{h:"ソートは本棚の並べ替え",body:`<div class="analogy">散らかった本棚を背の順に並べ替えます。隣同士を比べ続ける素朴な方法と、山を分けて整える賢い方法では速さが違います。</div>
<table><tr><th>方法</th><th>平均</th><th>最悪</th><th>特徴</th></tr><tr><td>バブル／挿入／選択</td><td>O(n²)</td><td>O(n²)</td><td>単純だが遅い</td></tr><tr><td>クイックソート</td><td>O(n log n)</td><td>O(n²)</td><td>基準で分ける。最悪に注意</td></tr><tr><td>マージソート</td><td>O(n log n)</td><td>O(n log n)</td><td>安定。追加メモリ必要</td></tr></table>
<p><b>マージソート</b>は、本の山を半分に分け、さらに分け、整った小さな山同士を併合（マージ）していきます。分けて解く<b>分割統治法</b>です。</p>
<div class="fig"><svg viewBox="0 0 320 120" width="100%"><rect x="110" y="8" width="100" height="24" rx="6" fill="#4dc3ff"/><rect x="45" y="48" width="85" height="24" rx="6" fill="#ffd23f"/><rect x="190" y="48" width="85" height="24" rx="6" fill="#ffd23f"/><rect x="15" y="88" width="60" height="24" rx="6" fill="#2ee66b"/><rect x="85" y="88" width="60" height="24" rx="6" fill="#2ee66b"/><rect x="175" y="88" width="60" height="24" rx="6" fill="#2ee66b"/><rect x="245" y="88" width="60" height="24" rx="6" fill="#2ee66b"/><text x="160" y="24" text-anchor="middle" fill="#222" font-size="12">分ける</text><text x="87" y="64" text-anchor="middle" fill="#222" font-size="12">分ける</text><text x="232" y="64" text-anchor="middle" fill="#222" font-size="12">分ける</text><text x="160" y="80" text-anchor="middle" fill="#f2f2ff" font-size="11">整えて併合していく</text></svg></div>
<div class="term"><b>安定ソート</b>＝同じ値の順序が保たれること。マージソートは「安定・最悪O(n log n)・追加メモリ必要」の3点セットです。</div>`},
{h:"ハッシュはロッカー番号を計算で決める",body:`<div class="analogy">荷物を預けるとき、係員が名前から計算して「37番ロッカー」と決めてくれたら、探すときも同じ計算で一発でたどり着けます。</div>
<p>キーを計算して格納位置を決める仕組みが<b>ハッシュテーブル</b>。Pythonの辞書（dict）がまさにこれです。</p>
<pre><code>d = {'tanaka': 90, 'sato': 75}
print(d['tanaka'])  # 90（一発で引ける）</code></pre>
<p>平均の探索は <b>O(1)</b>。人数が増えても、ほぼ同じ速さです。</p>
<p>ただし、違う名前が同じロッカー番号になってしまう<b>衝突</b>が増えると遅くなります。「平均O(1)、衝突で悪化」が正確な言い方です。</p>
<div class="term"><b>対比</b> 線形探索O(n)／二分探索O(log n)／ハッシュ平均O(1)。速い順に並べられるようにしましょう。</div>`},
{h:"再帰はマトリョーシカ",body:`<div class="analogy">ロシアのマトリョーシカ人形を開けると、中に小さい人形がいて、また開けるともっと小さい人形。最後の小さい人形が「終わり」です。</div>
<p>関数が自分自身を呼ぶのが<b>再帰</b>。最後の人形にあたる<b>基底条件</b>がないと、永遠に開け続けてしまいます。例として、前の2つを足していく<b>フィボナッチ数列</b>を計算します。</p>
<pre><code>def fib(n):
    if n &lt; 2:      # 基底条件（最後の人形）
        return n
    return fib(n - 1) + fib(n - 2)

print(fib(6))  # 8</code></pre>
<p>ところがこの書き方には落とし穴があります。fib(4)を計算する途中で fib(2) を何度も計算し直すのです。nが大きいと<b>指数的に遅く</b>なります。</p>
<p>一度計算した答えをメモしておく<b>メモ化</b>を使えば、O(n)まで速くなります。</p>
<div class="term"><b>再帰の確認点</b> 基底条件があるか／同じ計算を繰り返していないか。</div>`},
{h:"BFSは池の波紋、ヒープは一番小さい山",body:`<div class="analogy">池に石を投げると、波紋は近いところから順に広がります。近いノードから順に訪れるのが<b>幅優先探索（BFS）</b>です。</div>
<p>発見した順に処理するので、使うのは先入れ先出しの<b>キュー（FIFO）</b>。行列に並ぶイメージです。逆に、奥へ奥へ進む深さ優先探索（DFS）は、積み重ねた皿のような<b>スタック（LIFO）</b>を使います。</p>
<div class="analogy">次は、常に一番小さいものがてっぺんに来る山。<b>二分ヒープ</b>（優先度付きキュー）です。救急の優先順位のように、緊急度が高いものから取り出せます。</div>
<pre><code>import heapq
h = [3, 1, 4]
heapq.heapify(h)
print(heapq.heappop(h))  # 1（最小が先）
print(h)                 # [3, 4]</code></pre>
<p>最小を見るだけならO(1)。取り出した後は山を整え直すので <b>O(log n)</b> かかります。挿入も同じくO(log n)です。</p>
<div class="term"><b>対で覚える</b> BFS＝キュー、DFS＝スタック。ヒープの挿入・取り出しはO(log n)。</div>`},
{h:"まとめ",body:`<div class="summary"><p><b>この章のまとめ</b></p>
<ul><li>O記法は「nが増えたときの手間の増え方」</li><li>二分探索はソート済みが前提でO(log n)</li><li>速いソートは平均O(n log n)、単純なソートはO(n²)</li><li>ハッシュ（dict）は平均O(1)、衝突で悪化</li><li>再帰は基底条件と重複計算に注意</li></ul></div>
<p><b>演習で確かめる前に覚える3点</b></p>
<ul><li>マージソート＝安定・最悪O(n log n)・追加メモリ必要</li><li>BFS＝キュー（FIFO）、DFS＝スタック（LIFO）</li><li>ヒープは最小参照O(1)、取り出し・挿入O(log n)</li></ul>
<p>探し方と並べ方が分かりました。最後は、機械学習を実際に回すための手順です。</p>`}
]},
{id:"prog-ml",cat:"プログラミング",unit:"機械学習ライブラリ実装",title:"機械学習ライブラリ実装 ― 模試と工場",emoji:"🤖",pages:[
{h:"train_test_splitは模試の分け方",body:`<div class="analogy">受験勉強で、問題集を全部解いてから同じ問題で模試を受けたら、点数は当てになりません。練習用と本番用を分ける必要があります。</div>
<p>機械学習でも、学習用（訓練データ）と評価用（テストデータ）に分けます。それが <b>train_test_split</b> です。</p>
<pre><code>from sklearn.model_selection import train_test_split
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, stratify=y, random_state=0)</code></pre>
<div class="analogy">クラス分けで、男女比が極端に偏らないよう配慮するようなものです。<b>stratify=y</b> は、訓練側とテスト側で<b>クラスの比率をほぼ同じ</b>に保ちます。</div>
<p>特に「病気の人が全体の1%だけ」のような不均衡データでは、たまたまテスト側に病気の人がいない、という事故を防げます。</p>
<div class="term"><b>定型</b> 分類の分割では stratify=y を付ける。random_stateは再現性のための種です。</div>`},
{h:"StandardScalerと、カンニング（リーケージ）",body:`<div class="analogy">身長（cm）と体重（kg）をそのまま比べると、数字の大きい方が目立ちすぎます。ものさしをそろえるのが<b>標準化</b>です。</div>
<p><b>StandardScaler</b> は、平均を0、ばらつき（標準偏差）を1にそろえます。平均と標準偏差を「測る」作業が <b>fit</b>、実際に変換するのが <b>transform</b> です。</p>
<pre><code>from sklearn.preprocessing import StandardScaler
scaler = StandardScaler()
X_train_s = scaler.fit_transform(X_train)  # 訓練で測って変換
X_test_s = scaler.transform(X_test)        # テストは変換だけ</code></pre>
<div class="analogy">テストの答えを先に見てから勉強するのがカンニング。全データでfitすると、テスト側の情報が前処理に漏れて、評価が実際より良く見えます。これが<b>データリーケージ</b>です。</div>
<div class="term"><b>鉄則</b> fitは訓練データだけ、transformは両方。全データfit・テストfitはどちらもリーケージです。</div>`},
{h:"適合率は「陽性と言ったうち、本物はどれだけ」",body:`<div class="analogy">迷惑メール判定を考えます。「迷惑だ」と判定したメールのうち、本当に迷惑だった割合。これが<b>適合率（precision）</b>です。</div>
<table><tr><th></th><th>実際は陽性</th><th>実際は陰性</th></tr><tr><td>陽性と予測</td><td>TP（当たり）</td><td>FP（空振り）</td></tr><tr><td>陰性と予測</td><td>FN（見逃し）</td><td>TN</td></tr></table>
<pre><code>TP, FP, FN = 80, 20, 40
precision = TP / (TP + FP)  # 80/100 = 0.80
recall = TP / (TP + FN)     # 80/120 = 0.67</code></pre>
<p><b>再現率（recall）</b>は「本物の陽性のうち、見つけられた割合」。見逃しの少なさです。</p>
<div class="term"><b>分母で区別</b> 適合率の分母は「予測した陽性」TP+FP。再現率の分母は「実際の陽性」TP+FN。取り違えが一番の落とし穴です。</div>
<p>迷惑メールを誤って捨てたくないなら適合率、病気を見逃したくないなら再現率が大事、という使い分けも覚えましょう。</p>`},
{h:"Pipelineは工場のベルトコンベア",body:`<div class="analogy">工場では、洗浄→加工→検査がベルトコンベアでつながっています。順番を間違えたり、工程を飛ばしたりしません。</div>
<p><b>Pipeline</b> は前処理とモデルを1つの流れに束ねます。交差検証でも、各回で訓練部分だけで前処理をfitし、検証部分にはtransformだけを適用してくれるので、リーケージを防げます。</p>
<pre><code>from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
pipe = Pipeline([
    ('scaler', StandardScaler()),
    ('model', LogisticRegression()),
])
pipe.fit(X_train, y_train)
print(pipe.score(X_test, y_test))</code></pre>
<div class="analogy">色の名前（赤・青・緑）を数字の列に変えるのが <b>OneHotEncoder</b>。本番で見たことのない色（紫）が来たらどうするか。</div>
<pre><code>from sklearn.preprocessing import OneHotEncoder
enc = OneHotEncoder(handle_unknown='ignore')</code></pre>
<p><b>handle_unknown='ignore'</b> なら、未知カテゴリは全部0の列として扱われ、エラーになりません。デフォルトの 'error' では例外が出ます。</p>
<div class="term"><b>実務の安全策</b> 本番には未知カテゴリが来る前提で ignore を設定します。</div>`},
{h:"PyTorch学習ループは料理の手順",body:`<div class="analogy">料理では「まな板を拭く→材料を入れる→味見する→直す」の順番が大事です。順番を間違えると、前の料理の味が混ざります。</div>
<pre><code>for x, y in loader:
    optimizer.zero_grad()   # 1. 前回の勾配を消す
    pred = model(x)         # 2. 予測する（forward）
    loss = loss_fn(pred, y) # 3. 誤差を測る
    loss.backward()         # 4. 勾配を計算する
    optimizer.step()        # 5. パラメータを更新</code></pre>
<p>PyTorchでは勾配が<b>累積</b>する仕様なので、<b>zero_grad</b> を忘れると前のバッチの勾配が残り続けます。頻出のバグです。</p>
<div class="fig"><svg viewBox="0 0 320 80" width="100%"><rect x="2" y="22" width="58" height="36" rx="7" fill="#ff5470"/><rect x="66" y="22" width="58" height="36" rx="7" fill="#4dc3ff"/><rect x="130" y="22" width="58" height="36" rx="7" fill="#ffd23f"/><rect x="194" y="22" width="58" height="36" rx="7" fill="#a8a8d0"/><rect x="258" y="22" width="58" height="36" rx="7" fill="#2ee66b"/><text x="31" y="44" text-anchor="middle" fill="#222" font-size="10">消す</text><text x="95" y="44" text-anchor="middle" fill="#222" font-size="10">予測</text><text x="159" y="44" text-anchor="middle" fill="#222" font-size="10">誤差</text><text x="223" y="44" text-anchor="middle" fill="#222" font-size="10">勾配</text><text x="287" y="44" text-anchor="middle" fill="#222" font-size="10">更新</text></svg></div>
<div class="term"><b>順序</b> zero_grad → forward → loss → backward → step。「消す→計算する→更新する」と覚えましょう。</div>`},
{h:"評価モードは本番の衣装",body:`<div class="analogy">練習ではラフな格好でも、本番では衣装を整えます。モデルにも「練習用」と「本番用」の振る舞いがあります。</div>
<pre><code>model.eval()              # 評価モードに切り替え
with torch.no_grad():     # 勾配計算を止める
    pred = model(x_test)</code></pre>
<p><b>model.eval()</b> は、Dropout（ランダムに無効化する仕組み）やBatchNormを評価用の振る舞いに切り替えます。train()のままだと、評価のたびに結果がぶれてしまいます。</p>
<p><b>torch.no_grad()</b> は「学習しないので勾配は不要」という宣言。メモリと計算を節約できます。</p>
<div class="fig"><svg viewBox="0 0 320 100" width="100%"><rect x="20" y="20" width="130" height="60" rx="8" fill="#ffd23f"/><rect x="170" y="20" width="130" height="60" rx="8" fill="#2ee66b"/><text x="85" y="45" text-anchor="middle" fill="#222" font-size="12">学習 model.train()</text><text x="85" y="65" text-anchor="middle" fill="#222" font-size="11">Dropout有効・勾配あり</text><text x="235" y="45" text-anchor="middle" fill="#222" font-size="12">評価 model.eval()</text><text x="235" y="65" text-anchor="middle" fill="#222" font-size="11">no_gradで推論</text></svg></div>
<div class="term"><b>2点セット</b> 評価＝eval＋no_grad。stepやbackwardは学習時の操作で、評価では使いません。</div>`},
{h:"まとめ",body:`<div class="summary"><p><b>この章のまとめ</b></p>
<ul><li>分割は stratify=y でクラス比率を保つ</li><li>fitは訓練だけ。リーケージはカンニング</li><li>適合率は分母が予測陽性、再現率は分母が実際陽性</li><li>前処理＋モデルはPipelineに束ねる</li><li>未知カテゴリには handle_unknown='ignore'</li></ul></div>
<p><b>演習で確かめる前に覚える3点</b></p>
<ul><li>学習ループは zero_grad→forward→loss→backward→step</li><li>評価は model.eval()＋torch.no_grad()</li><li>前処理のfitをテスト側に触れさせない</li></ul>
<p>手順が見えてきました。あとは演習で、手を動かして確かめていきましょう。</p>`}
]}
];
