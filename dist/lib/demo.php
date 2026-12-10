<?php
/* Calendario de muestra (enlace para/demo), en español o inglés · desarrollado por analize */
if (!defined('ADV')) { http_response_code(404); exit; }

function demo_gifts($lang = 'es')
{
    if ($lang === 'en') {
        return array(
            1 => array('Breakfast in bed', 'Don\'t get up early tomorrow: breakfast is on me, with everything you love.', 'Something tasty to start December'),
            2 => array('Coupon: movie of your choice', 'You pick the movie and I bring the popcorn. No complaints, I promise.', 'Find your favourite pyjamas'),
            3 => array('A little note', 'I love you, Graciela. Thank you for always being here, and for being you.', 'Read it slowly'),
            4 => array('Surprise walk', 'On Saturday I\'ll pick you up at 11. Wear comfy shoes.', 'Let\'s go for a walk'),
            5 => array('Hot chocolate', 'For the nights when we only want to talk.', 'Something warm'),
            6 => array('A playlist for you', '24 songs that remind me of you. Listen to them in order.', 'Put your headphones on'),
            7 => array('Game night', 'You, me and that board game you always win.', 'Get ready to lose (or not)'),
            8 => array('A day without chores', 'Today you don\'t wash or tidy anything. I\'ve got it.', 'Today you rest'),
            9 => array('Your favourite dessert', 'Go to the kitchen, I left something in the fridge.', 'Check the fridge'),
            10 => array('20-minute massage', 'Valid tonight. Soft music included.', 'Relax'),
            11 => array('Happy 8 months', 'Happy 8 months. Thank you for every day by your side. I love you, G.', 'Today is a special day'),
            12 => array('A framed photo', 'Our favourite photo, now on the wall.', 'A memory of ours'),
            13 => array('Sunset picnic', 'Basket, blanket and the best sunset in town.', 'Something outdoors'),
            14 => array('Cooking class together', 'We\'re going to learn to make pasta from scratch.', 'We\'ll make a mess'),
            15 => array('Unlimited hugs coupon', 'Redeem it whenever you want, as many times as you want.', 'It never expires'),
            16 => array('Spa afternoon at home', 'Face masks, candles and zero phones.', 'Total disconnection'),
            17 => array('Lit-up tree', 'Today we finish decorating the tree with new lights.', 'Shine'),
            18 => array('That book you wanted', 'The one you were looking at in the bookshop. It\'s yours now.', 'For the holidays'),
            19 => array('Christmas cookies', 'We\'ll bake cookies and decorate the ugliest ones.', 'With sprinkles'),
            20 => array('A tiny gift', 'It\'s hidden in the pocket of your favourite jacket.', 'Check your pockets'),
            21 => array('A night under the stars', 'Let\'s watch the sky far from the city.', 'Wrap up warm'),
            22 => array('A letter for next year', 'Let\'s write down what we dream of for the year ahead.', 'Bring a pen'),
            23 => array('Christmas movie marathon', 'Three Christmas movies, blankets and chocolate.', 'Tomorrow is Christmas Eve'),
            24 => array('Merry Christmas Eve', 'Thank you for every day of this December. I\'ll give you the last gift in person.', 'The best for last'),
        );
    }
    return array(
        1 => array('Desayuno en la cama', 'Mañana no te levantes temprano: el desayuno va por mi cuenta, con todo lo que te gusta.', 'Algo rico para empezar diciembre'),
        2 => array('Cupón: película a tu elección', 'Tú eliges la película y yo pongo las cabritas. Sin reclamos, prometido.', 'Busca tu pijama favorito'),
        3 => array('Una notita', 'Te amo, Graciela. Gracias por estar siempre y por ser tú.', 'Léela despacio'),
        4 => array('Paseo sorpresa', 'El sábado te paso a buscar a las 11. Lleva zapatillas cómodas.', 'Vamos a caminar'),
        5 => array('Chocolate caliente', 'Para las noches en que solo queremos conversar.', 'Algo calentito'),
        6 => array('Una playlist para ti', '24 canciones que me recuerdan a ti. Escúchala en orden.', 'Ponte audífonos'),
        7 => array('Noche de juegos', 'Tú, yo y ese juego de mesa que siempre me ganas.', 'Prepárate para perder (o no)'),
        8 => array('Un día sin quehaceres', 'Hoy no lavas ni ordenas nada. Yo me encargo.', 'Hoy descansas'),
        9 => array('Tu postre favorito', 'Pasa por la cocina, te dejé algo en el refrigerador.', 'Mira el refrigerador'),
        10 => array('Masaje de 20 minutos', 'Válido hoy en la noche. Música suave incluida.', 'Relájate'),
        11 => array('Feliz 8 meses', 'Feliz 8 meses. Gracias por cada día a tu lado. Te amo, G.', 'Hoy es un día especial'),
        12 => array('Una foto enmarcada', 'Nuestra foto favorita, ahora en la pared.', 'Un recuerdo nuestro'),
        13 => array('Picnic al atardecer', 'Canasta, mantita y el mejor atardecer de la ciudad.', 'Algo al aire libre'),
        14 => array('Clase de cocina juntos', 'Vamos a aprender a hacer pasta desde cero.', 'Mancharemos la cocina'),
        15 => array('Cupón de abrazos ilimitados', 'Canjeable cuando quieras, las veces que quieras.', 'No vence nunca'),
        16 => array('Tarde de spa en casa', 'Mascarillas, velas y cero celulares.', 'Desconexión total'),
        17 => array('Árbol iluminado', 'Hoy terminamos de decorar el árbol con luces nuevas.', 'Brilla'),
        18 => array('Tu libro pendiente', 'Ese que mirabas en la librería. Ya es tuyo.', 'Para leer en vacaciones'),
        19 => array('Galletas navideñas', 'Hornearemos galletas y decoraremos las más feas.', 'Con chispas'),
        20 => array('Un regalo pequeñito', 'Está escondido en el bolsillo de tu chaqueta favorita.', 'Revisa tus bolsillos'),
        21 => array('Noche de estrellas', 'Vamos a mirar el cielo lejos de la ciudad.', 'Abrígate'),
        22 => array('Carta para el próximo año', 'Escribamos lo que soñamos para el año que viene.', 'Trae un lápiz'),
        23 => array('Maratón navideña', 'Tres películas navideñas, frazadas y chocolate.', 'Mañana es Nochebuena'),
        24 => array('Feliz Nochebuena', 'Gracias por cada día de este diciembre. El último regalo te lo doy en persona.', 'El mejor para el final'),
    );
}

function demo_calendar()
{
    $lang = req_lang();
    $season = season_now();
    $today = today_iso();
    // Antes del 12 de diciembre, la muestra se ve como si fuera ese día.
    $demoToday = $today < unlock_iso($season, 12) ? unlock_iso($season, 12) : $today;
    $now = now_dt();
    $nowMs = ($demoToday === $today) ? now_ms() : (new DateTime($demoToday . ' ' . $now->format('H:i:s'), tz()))->getTimestamp() * 1000;
    $days = array();
    foreach (demo_gifts($lang) as $n => $g) {
        $unlocked = $demoToday >= unlock_iso($season, $n);
        $d = array('day' => $n, 'unlocked' => $unlocked, 'unlockAt' => unlock_at($season, $n), 'hint' => $g[2], 'opened' => false);
        if ($unlocked) {
            $d['title'] = $g[0];
            $d['message'] = $g[1];
            $d['photo'] = '';
        }
        $days[] = $d;
    }
    $en = $lang === 'en';
    return array(
        'now' => $nowMs,
        'today' => $demoToday,
        'timezone' => CAL_TZ,
        'preview' => false,
        'demo' => true,
        'slug' => 'demo',
        'plan' => 24,
        'firstDay' => 1,
        'settings' => array('year' => $season, 'from' => $en ? 'The one who loves you most' : 'Quien más te quiere',
            'kicker' => $en ? 'For you' : 'Para ti', 'subtitle' => $en ? '24 days · 24 surprises' : '24 días · 24 sorpresas', 'theme' => 'rosa'),
        'expiresAt' => expires_at($season),
        'days' => $days,
    );
}
