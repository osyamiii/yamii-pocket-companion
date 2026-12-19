// ASCII art generated from the owner's reference images.
const EYE =
  "                               .      .\n                            ... ccc.oooxxxokko:c:.c\n                       ..:::oxxkko:.:oxkOkxccxkkOOoxcc .\n                    ..:oc:.:ccoxcokOOOk0O0Oxk0kkOOOOkxxxoc...\n                  .:coc:cc.oxkkxO0O0XKKK000KX00KXK000k0kxkkxx::..\n              ..:::c:.:oxxxo:...k00XK00XK00KKX0kxkO00KK00KOxk:oxkkc\n           ..:c:c:.:::xOk:    .O0KK0K0O000KKKK0O0:.. o000KKX0Ox:ckkO:\n         ..:cc::. .cxOk.      x0K0KKOx. .xkK0KX00c    ..oxkOOOOxx:oxk:.\n        ..:.....oxkkx.        x000K0xc    okO0K00c        :kOOO0kkxox:\n      ....  ..:xk0c           .k00000xkkxxxK000kx.        .xxxxOkxOx:..\n  .......   cxOkxkcc.          .xxxk000OOkxk0Kkx.       .cxkkkxooxxx::..\n ..:       .::oxkkxkxc...        .ox0OO000kKxk.   . ..ooxxc:::. .:::...\n      .    .   ...c:ccxxx:::::..:. .ckk00Ok:..:::xkxoxxko:::.:.... :.\n      .         .:cc:....::cxkkxooxoxxkOOkxkxxkkxxx:oc:::::c:\n                     ::c..........:.::::xxooo:::::::..  :c:\n                  ..    ...:::::::::: ..c::...::::cc::..  .\n                      .   .... ..    :::::::..      .";
const HANDS =
  "      .:*******:....\n ..::*oooooooooooo***:*:::                                                                  ...:****\n*ooo********ooooooooo******:                                                           .:::*oooooooo\no::::......:*oooooooo***ooo***...                                          .::::::::o**ooooooooooooo\no:..........:*oooooo*...::::::::*::.                       .::::::::::ooooooo**:**..:.:*oooooooooooo\n:........:..::o*:**oo*:..:........:*:.                ::**:*oooooo*::*oooooo:...:.....:::::**:::::*o\n.......:.     :*::*oooo*::... ..... ...              :::.    :.*::::*oo**o::........................\n.......           :::oooo*...  ....  .**                       .::**::...........:.   .      ...::::\n.....                 :::..::.  ....                         .*o*....:*:.::...:::                  :\n:                        . .:                               :*::.::......:::*:.\n                                                             .*..:.:. ..:. .\n                                                             .*::::: :::.\n                                                              ::::*: :*.";

export function AsciiArt({ art, label }: { art: "eye" | "hands"; label: string }) {
  return (
    <pre className="ascii-art" data-art={art} role="img" aria-label={label}>
      {art === "eye" ? EYE : HANDS}
    </pre>
  );
}
