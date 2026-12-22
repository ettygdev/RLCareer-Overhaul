#pragma once
#include <algorithm>
#include <random>
#include <array>
#include <vector>

namespace seriesSim {
struct Contribution { int score=0, goals=0, assists=0, shots=0, saves=0, demos=0; };
using Teams=std::array<std::vector<Contribution>,2>;
template<class Generator>
void distribute(Teams& sides,int blueGoals,int orangeGoals,int left,Generator& random) {
    auto pick=[&](int size){return std::uniform_int_distribution<int>(0,size-1)(random);};
    for(int team=0;team<2;++team){
        auto& us=sides[team];
        auto& them=sides[1-team];
        const int n=static_cast<int>(us.size());
        if(!n)continue;
        for(int g=0;g<(team?orangeGoals:blueGoals);++g){
            const int scorer=pick(n);
            auto& p=us[scorer];
            ++p.goals; ++p.shots; p.score+=110;
            if(n>1 && pick(100)<65){
                auto& helper=us[(scorer+1+pick(n-1))%n];
                ++helper.assists; helper.score+=50;
            }
        }
        // Only add events from the unplayed time. Saves require an opposing shot.
        for(int s=0;s<left;++s){
            if(pick(1000)<18){
                auto& p=us[pick(n)];
                ++p.shots; p.score+=10;
                if(!them.empty() && pick(100)<67){
                    auto& keeper=them[pick(static_cast<int>(them.size()))];
                    ++keeper.saves; keeper.score+=50;
                }
            }
            if(pick(1000)<7)++us[pick(n)].demos;
            if(pick(100)<16*n)us[pick(n)].score+=2;
        }
    }
}
struct Result { int blue, orange; bool overtime; };
template<class Generator>
Result finish(int left, int duration, int blue, int orange, int blueShots, int orangeShots,
              bool overtime, Generator& random) {
    // Smooth short samples with a neutral 2.5 goals per side per five minutes.
    const int played = std::max(0,duration-left);
    const auto rate = [played](int goals,int shots) {
        return std::clamp((2.5 + .55*goals + .15*shots)/(300.0+played),.004,.025);
    };
    const double a=rate(blue,blueShots), b=rate(orange,orangeShots);
    std::uniform_real_distribution<double> roll(0,1);
    for (int second=0; !overtime && second<left; ++second) {
        const double chance=roll(random);
        if (chance<a) ++blue;
        else if (chance<a+b) ++orange;
    }
    if (blue==orange) {
        overtime=true;
        if (roll(random)<a/(a+b)) ++blue;
        else ++orange;
    }
    return {blue,orange,overtime};
}
}
